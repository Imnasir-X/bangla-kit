package io.github.imnasirx.banglakit;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Digits, number words, taka text and lakh/crore commas.
 *
 * <p>Numbers are given as text, so that amounts of any size stay exact: {@code toTaka("1250.50")}.
 * The text can have Bangla digits and commas. For a {@code BigDecimal} use {@code toPlainString()}.
 */
public final class Numbers {
  private static final Pattern NUMBER = Pattern.compile("([+-])?([0-9]+)(?:\\.([0-9]+))?");
  /** Commas only as Western (1,234,567) or lakh (12,34,567) grouping. */
  private static final Pattern GROUPED =
      Pattern.compile(
          "[+-]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,2}(?:,[0-9]{2})+,[0-9]{3})(?:\\.[0-9]+)?");
  private static final List<String> WORDS = Data.list(Data.get("words"));

  private Numbers() {}

  /** How to write number words. Create one and change what you need. */
  public static final class Options {
    private String hundred = " শত";
    private String lakh = "লক্ষ";
    private String negative = "ঋণাত্মক";
    private String point = "দশমিক";
    private boolean only = true;

    /** Write পাঁচশো instead of পাঁচ শত. */
    public Options colloquialHundred() {
      hundred = "শো";
      return this;
    }

    /** The word for 1,00,000: লক্ষ (default) or লাখ. */
    public Options lakh(String word) {
      lakh = word;
      return this;
    }

    public Options negativeWord(String word) {
      negative = word;
      return this;
    }

    public Options pointWord(String word) {
      point = word;
      return this;
    }

    /** Whether {@link Numbers#toTaka} ends with মাত্র. Default true. */
    public Options only(boolean value) {
      only = value;
      return this;
    }
  }

  /** Write 0-9 as ০-৯. Everything else stays. */
  public static String toBanglaDigits(String value) {
    return shiftDigits(value, '0', '০');
  }

  /** Write ০-৯ as 0-9. Everything else stays. */
  public static String toEnglishDigits(String value) {
    return shiftDigits(value, '০', '0');
  }

  private static String shiftDigits(String value, char from, char to) {
    StringBuilder out = new StringBuilder(value);
    for (int i = 0; i < out.length(); i++) {
      int d = out.charAt(i) - from;
      if (d >= 0 && d <= 9) out.setCharAt(i, (char) (to + d));
    }
    return out.toString();
  }

  static BigDecimal parse(String value) {
    String text = toEnglishDigits(Data.trim(value));
    if (GROUPED.matcher(text).matches()) text = text.replace(",", "");
    Matcher m = NUMBER.matcher(text);
    if (!m.matches()) throw new IllegalArgumentException("Not a valid number: \"" + value + "\"");
    return new BigDecimal(m.group());
  }

  private static String integerWords(String digits, Options o) {
    digits = digits.replaceFirst("^0+", "");
    if (digits.isEmpty()) return WORDS.get(0);
    List<String> parts = new ArrayList<>();
    int cut = Math.max(0, digits.length() - 7);
    if (cut > 0) parts.add(integerWords(digits.substring(0, cut), o) + " কোটি");
    int rest = Integer.parseInt(digits.substring(cut));
    int lakh = rest / 100000;
    int thousand = rest / 1000 % 100;
    int hundred = rest / 100 % 10;
    if (lakh > 0) parts.add(WORDS.get(lakh) + " " + o.lakh);
    if (thousand > 0) parts.add(WORDS.get(thousand) + " হাজার");
    if (hundred > 0) parts.add(WORDS.get(hundred) + o.hundred);
    if (rest % 100 > 0) parts.add(WORDS.get(rest % 100));
    return String.join(" ", parts);
  }

  /** Write a number in Bangla words: "1250000" is বারো লক্ষ পঞ্চাশ হাজার. */
  public static String toWords(String value) {
    return toWords(value, new Options());
  }

  public static String toWords(String value, Options options) {
    BigDecimal n = parse(value);
    String[] parts = n.abs().toPlainString().split("\\.");
    StringBuilder out = new StringBuilder(integerWords(parts[0], options));
    if (parts.length > 1) {
      out.append(' ').append(options.point);
      for (char d : parts[1].toCharArray()) out.append(' ').append(WORDS.get(d - '0'));
    }
    return n.signum() < 0 ? options.negative + " " + out : out.toString();
  }

  /** Write an amount the way a cheque does. Poisha are rounded half up. */
  public static String toTaka(String value) {
    return toTaka(value, new Options());
  }

  public static String toTaka(String value, Options options) {
    BigDecimal n = parse(value).setScale(2, RoundingMode.HALF_UP);
    String[] parts = n.abs().toPlainString().split("\\.");
    boolean poisha = !parts[1].equals("00");
    List<String> out = new ArrayList<>();
    if (n.signum() < 0) out.add(options.negative);
    if (!parts[0].equals("0") || !poisha) out.add(integerWords(parts[0], options) + " টাকা");
    if (poisha) out.add(integerWords(parts[1], options) + " পয়সা");
    if (options.only) out.add("মাত্র");
    return String.join(" ", out);
  }

  /** Put commas the South Asian way: "1234567" is 12,34,567. The decimals stay as they are. */
  public static String formatLakh(String value) {
    return group(parse(value));
  }

  /** The same, rounded half up to a fixed number of decimals, from 0 to 20. */
  public static String formatLakh(String value, int fractionDigits) {
    if (fractionDigits < 0 || fractionDigits > 20) {
      throw new IllegalArgumentException("fractionDigits must be a whole number from 0 to 20");
    }
    return group(parse(value).setScale(fractionDigits, RoundingMode.HALF_UP));
  }

  private static String group(BigDecimal n) {
    String[] parts = n.abs().toPlainString().split("\\.");
    StringBuilder whole = new StringBuilder(parts[0]);
    for (int i = whole.length() - 3; i > 0; i -= 2) whole.insert(i, ',');
    if (parts.length > 1) whole.append('.').append(parts[1]);
    return (n.signum() < 0 ? "-" : "") + whole;
  }
}
