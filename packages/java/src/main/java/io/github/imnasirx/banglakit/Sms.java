package io.github.imnasirx.banglakit;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Count SMS parts and cost, and make a message cheaper without changing its words. */
public final class Sms {
  public static final String GSM_7 = "GSM-7";
  public static final String UCS_2 = "UCS-2";

  private static final Map<String, Object> TABLE = Data.map(Data.get("sms"));
  private static final Set<String> BASIC = letters("basic");
  private static final Set<String> EXTENDED = letters("extended");
  private static final Set<String> HIDDEN = letters("hidden");
  private static final Map<String, String> PLAIN = Data.map(TABLE.get("plain"));
  private static final Map<String, String> COMPACT = Data.map(TABLE.get("compact"));
  private static final String SPACES = "[" + Data.SPACE + "]+";
  private static final Pattern[] TIDY = {
    Pattern.compile("[ \\t]+(?=\\r?\\n|\\z)"),
    Pattern.compile("\\A" + SPACES),
    Pattern.compile(" {2,}"),
    Pattern.compile("(?:\\r?\\n){3,}"),
    Pattern.compile(SPACES + "\\z"),
  };
  private static final String[] TIDY_TO = {"", "", " ", "\n\n", ""};

  private Sms() {}

  private static Set<String> letters(String name) {
    return new HashSet<>(Data.chars((String) TABLE.get(name)));
  }

  /** Settings for {@link #info} and {@link #optimize}. Create one and change what you need. */
  public static final class Options {
    private String encoding = "auto";
    private final Map<String, BigDecimal> prices = new HashMap<>();
    private int recipients = 1;
    private boolean parts;
    private final Map<String, int[]> limits = new HashMap<>();

    public Options() {
      limits.put(GSM_7, new int[] {160, 153});
      limits.put(UCS_2, new int[] {70, 67});
    }

    /** auto (default), gsm7 or ucs2 */
    public Options encoding(String value) {
      if (!value.equals("auto") && !value.equals("gsm7") && !value.equals("ucs2")) {
        throw new IllegalArgumentException(
            "Unknown encoding \"" + value + "\", use auto, gsm7 or ucs2");
      }
      encoding = value;
      return this;
    }

    /** What one SMS costs in taka, as text: "0.25". */
    public Options costPerSegment(String price) {
      return costPerSegment(GSM_7, price).costPerSegment(UCS_2, price);
    }

    /** A price for one encoding, {@link Sms#GSM_7} or {@link Sms#UCS_2}. */
    public Options costPerSegment(String encoding, String price) {
      prices.put(encoding, Numbers.parse(price));
      return this;
    }

    public Options recipients(int count) {
      if (count < 1) {
        throw new IllegalArgumentException("recipients must be a whole number of 1 or more");
      }
      recipients = count;
      return this;
    }

    /** Characters in a single SMS, and in each part of a longer one, if your gateway differs. */
    public Options limits(String encoding, int single, int multi) {
      if (single < 1 || multi < 2) {
        throw new IllegalArgumentException(
            "limits need whole numbers: single 1 or more, multi 2 or more");
      }
      limits.put(encoding, new int[] {single, multi});
      return this;
    }

    /** Also return the text of each part. */
    public Options withParts() {
      parts = true;
      return this;
    }
  }

  public static final class Info {
    /** {@link Sms#GSM_7} or {@link Sms#UCS_2} */
    public final String encoding;
    public final int characters;
    /** Characters as the network counts them. */
    public final int units;
    /** How many SMS will be sent to one person. */
    public final int segments;
    public final int perSegment;
    /** Units left in the last SMS. */
    public final int remaining;
    /** Characters that force the 70 character limit. */
    public final List<String> nonGsmChars;
    /** Total cost in taka with two decimals, or null without a price. */
    public final String cost;
    /** The text of each part, or null. */
    public final List<String> parts;

    private Info(
        String encoding, int characters, int units, List<String> parts, int perSegment, int last,
        Set<String> nonGsm, Options o) {
      this.encoding = encoding;
      this.characters = characters;
      this.units = units;
      this.segments = parts.size();
      this.perSegment = perSegment;
      this.remaining = perSegment - last;
      this.nonGsmChars = Collections.unmodifiableList(new ArrayList<>(nonGsm));
      BigDecimal price = o.prices.get(encoding);
      this.cost =
          price == null
              ? null
              : price
                  .multiply(BigDecimal.valueOf((long) segments * o.recipients))
                  .setScale(2, RoundingMode.HALF_UP)
                  .toPlainString();
      this.parts = o.parts ? Collections.unmodifiableList(parts) : null;
    }
  }

  public static final class Change {
    /** plain, hidden, space, compact or taka */
    public final String code;
    public final String from;
    public final String to;
    public final int count;

    private Change(String code, String from, String to, int count) {
      this.code = code;
      this.from = from;
      this.to = to;
      this.count = count;
    }
  }

  public static final class Plan {
    public final Info before;
    /** The message to send. The same as the input when nothing would save money. */
    public final String text;
    public final Info after;
    public final List<Change> changes;
    public final int savedSegments;
    /** How many units to cut by hand to save one more SMS. 0 when that is not possible. */
    public final int unitsToNextSaving;
    /** Characters that keep an English message at the 70 character limit. */
    public final List<String> blockers;

    private Plan(
        Info before, String text, Info after, List<Change> changes, int cut, List<String> blockers) {
      this.before = before;
      this.text = text;
      this.after = after;
      this.changes = Collections.unmodifiableList(changes);
      this.savedSegments = before.segments - after.segments;
      this.unitsToNextSaving = cut;
      this.blockers = Collections.unmodifiableList(blockers);
    }
  }

  private static boolean isGsm(String c) {
    return BASIC.contains(c) || EXTENDED.contains(c);
  }

  /** Count the SMS a message needs. Bangla text gets 70 characters in one SMS, English gets 160. */
  public static Info info(String text) {
    return info(text, new Options());
  }

  public static Info info(String text, Options options) {
    List<String> chars = Data.chars(text);
    Set<String> other = new LinkedHashSet<>();
    for (String c : chars) if (!isGsm(c)) other.add(c);
    if (options.encoding.equals("gsm7") && !other.isEmpty()) {
      throw new IllegalArgumentException(
          "\"" + other.iterator().next() + "\" is not in the GSM-7 alphabet");
    }
    boolean gsm = other.isEmpty() && !options.encoding.equals("ucs2");
    String encoding = gsm ? GSM_7 : UCS_2;
    int[] limits = options.limits.get(encoding);
    int units = 0;
    for (String c : chars) units += width(c, gsm);
    List<String> parts = new ArrayList<>();
    int last = units;
    if (units <= limits[0]) {
      if (units > 0) parts.add(text);
    } else {
      StringBuilder current = new StringBuilder();
      last = 0;
      for (String c : chars) {
        int w = width(c, gsm);
        if (last + w > limits[1]) {
          parts.add(current.toString());
          current.setLength(0);
          last = 0;
        }
        current.append(c);
        last += w;
      }
      parts.add(current.toString());
    }
    int per = limits[parts.size() > 1 ? 1 : 0];
    if (gsm) other.clear();
    return new Info(encoding, chars.size(), units, parts, per, last, other, options);
  }

  private static int width(String c, boolean gsm) {
    return gsm ? (EXTENDED.contains(c) ? 2 : 1) : c.length();
  }

  /** Counts each kind of change, in the order they were first made. */
  private static final class Notes {
    final Map<String, Change> all = new LinkedHashMap<>();

    void add(String code, String from, String to) {
      Change old = all.get(code + from);
      all.put(
          code + from,
          old == null ? new Change(code, from, to, 1) : new Change(code, from, old.to, old.count + 1));
    }
  }

  /**
   * Make a message cheaper to send without changing what it says. Curly quotes, long dashes and ৳
   * force a whole English message to the 70 character limit. They are replaced when that saves
   * money. Words, numbers and Bangla text never change.
   */
  public static Plan optimize(String text) {
    return optimize(text, new Options());
  }

  public static Plan optimize(String text, Options options) {
    Info before = info(text, options);
    Notes notes = new Notes();
    List<String> chars = Data.chars(text);
    Set<String> blockers = new LinkedHashSet<>();
    for (String c : chars) {
      if (!HIDDEN.contains(c) && !isGsm(c) && !PLAIN.containsKey(c) && !c.equals("৳")) {
        blockers.add(c);
      }
    }
    boolean english = blockers.isEmpty();
    StringBuilder made = new StringBuilder();
    for (int i = 0; i < chars.size(); i++) {
      String c = chars.get(i);
      String prev = i > 0 ? chars.get(i - 1) : "";
      if (i > 0 && COMPACT.containsKey(prev + c)) {
        notes.add("compact", prev + c, COMPACT.get(prev + c));
        made.setLength(made.length() - prev.length());
        made.append(COMPACT.get(prev + c));
      } else if (HIDDEN.contains(c)) {
        notes.add("hidden", c, "");
      } else if (english && c.equals("৳")) {
        notes.add("taka", c, "Tk");
        if (prev.matches("[A-Za-z0-9]")) made.append(' ');
        made.append(i + 1 < chars.size() && chars.get(i + 1).equals(" ") ? "Tk" : "Tk ");
      } else if (english && !isGsm(c) && PLAIN.containsKey(c)) {
        notes.add("plain", c, PLAIN.get(c));
        made.append(PLAIN.get(c));
      } else {
        made.append(c);
      }
    }
    String out = made.toString();
    for (int k = 0; k < TIDY.length; k++) {
      String to = TIDY_TO[k];
      out =
          Data.swap(
              TIDY[k],
              out,
              m -> {
                notes.add("space", m.group(), to);
                return to;
              });
    }

    Info after = info(out, options);
    boolean cheaper =
        before.cost != null && after.cost != null
            ? new BigDecimal(after.cost).compareTo(new BigDecimal(before.cost)) < 0
            : after.segments < before.segments;
    List<Change> changes = new ArrayList<>(notes.all.values());
    if (!cheaper) {
      out = text;
      after = before;
      changes.clear();
    }
    int cut = 0;
    if (after.segments == 2) cut = after.units - options.limits.get(after.encoding)[0];
    else if (after.segments > 2) cut = after.perSegment - after.remaining;
    boolean bangla = false;
    for (String c : blockers) bangla |= c.charAt(0) >= '\u0985' && c.charAt(0) <= '\u09b9';
    if (bangla || !after.encoding.equals(UCS_2)) blockers.clear();
    return new Plan(before, out, after, changes, cut, new ArrayList<>(blockers));
  }
}
