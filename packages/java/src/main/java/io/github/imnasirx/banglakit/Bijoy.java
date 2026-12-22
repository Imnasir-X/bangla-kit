package io.github.imnasirx.banglakit;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Bijoy (SutonnyMJ) text to Unicode and back. BETA, like the other packages.
 *
 * <p>This follows packages/core/src/bijoy.ts and internal/clusters.ts.
 */
public final class Bijoy {
  private static final char HASANTA = '\u09cd';
  private static final char NUKTA = '\u09bc';
  private static final char RA = '\u09b0';
  private static final char YA = '\u09af';
  private static final char ZWJ = '\u200d';
  private static final char ZWNJ = '\u200c';
  private static final String PRE = "\u09bf\u09c7\u09c8";
  private static final String POST = "\u09be\u09c0\u09c1\u09c2\u09c3\u09c4\u09d7";
  private static final String SPLIT = "\u09cb\u09cc";
  private static final String MODS = "\u0981\u0982\u0983";
  /** Windows-1252 letters for 0x80 to 0x9F. A dot marks a code that has none. */
  private static final String CP1252 = "€.‚ƒ„…†‡ˆ‰Š‹Œ.Ž..‘’“”•–—˜™š›œ.žŸ";

  private enum Kind {
    PHALA, POST, MOD, PRE, REPH, HAS, CONS, VOWEL, OTHER
  }

  private static final class Glyph {
    final String unicode;
    final Kind kind;

    Glyph(String unicode) {
      this.unicode = unicode;
      this.kind = kindOf(unicode);
    }
  }

  private static final Map<String, Glyph> DECODE = new HashMap<>();
  private static final Map<String, String> ENCODE = new HashMap<>();
  private static final List<List<String>> FIXES;
  private static final int MAX_KEY;

  static {
    Map<String, Object> data = Data.map(Data.get("bijoy"));
    List<List<String>> table = Data.list(data.get("table"));
    int max = 1;
    for (List<String> row : table) {
      String flag = row.get(2);
      if (!"e".equals(flag)) {
        DECODE.put(row.get(0), new Glyph(row.get(1)));
        max = Math.max(max, row.get(0).length());
      }
      if (!"d".equals(flag)) ENCODE.putIfAbsent(row.get(1), row.get(0));
    }
    MAX_KEY = max;
    FIXES = Data.list(data.get("fixes"));
  }

  private Bijoy() {}

  private static char at(CharSequence s, int i) {
    return i >= 0 && i < s.length() ? s.charAt(i) : 0;
  }

  private static boolean in(String set, char c) {
    return set.indexOf(c) >= 0;
  }

  private static boolean isConsonant(char c) {
    return (c >= '\u0995' && c <= '\u09a8')
        || (c >= '\u09aa' && c <= '\u09b0')
        || (c >= '\u09b6' && c <= '\u09b9')
        || in("\u09b2\u09dc\u09dd\u09df\u09ce", c);
  }

  private static boolean isVowel(char c) {
    return (c >= '\u0985' && c <= '\u098c') || in("\u098f\u0990\u0993\u0994\u09e0\u09e1", c);
  }

  private static Kind kindOf(String u) {
    char c = u.charAt(0);
    if (u.equals("\u09cd")) return Kind.HAS;
    if (u.equals("\u09b0\u09cd")) return Kind.REPH;
    if (u.equals("\u09cd\u09b0") || u.equals("\u09cd\u09af")) return Kind.PHALA;
    if (u.equals("\u09cd\u09b0\u09cd\u09af")) return Kind.PHALA;
    if (u.length() == 1 && in(PRE, c)) return Kind.PRE;
    if (u.length() == 1 && in(POST, c)) return Kind.POST;
    if (u.length() == 1 && in(MODS, c)) return Kind.MOD;
    if (isConsonant(c)) return Kind.CONS;
    return isVowel(c) ? Kind.VOWEL : Kind.OTHER;
  }

  /** A C1 control is Windows-1252 text that was read as Latin-1. */
  static char cp1252(char c) {
    char real = c >= 0x80 && c <= 0x9f ? CP1252.charAt(c - 0x80) : '.';
    return real == '.' ? c : real;
  }

  private static final class Token {
    final String u;
    Kind kind;
    final int at;
    boolean moved;

    Token(String u, Kind kind, int at) {
      this.u = u;
      this.kind = kind;
      this.at = at;
    }
  }

  private static Kind kind(List<Token> tokens, int i) {
    return i >= 0 && i < tokens.size() ? tokens.get(i).kind : null;
  }

  private static boolean isTail(Kind k) {
    return k == Kind.PHALA || k == Kind.POST || k == Kind.MOD;
  }

  /**
   * Convert Bijoy text to Unicode Bangla. English letters and digits are always read as Bijoy, so do
   * not run English text through this.
   */
  public static String toUnicode(String text) {
    return toUnicode(text, false);
  }

  /**
   * @param strict throw an IllegalArgumentException on text that cannot be converted
   */
  public static String toUnicode(String text, boolean strict) {
    StringBuilder s = new StringBuilder(text);
    for (int i = 0; i < s.length(); i++) s.setCharAt(i, cp1252(s.charAt(i)));
    List<Token> tokens = new ArrayList<>();
    for (int i = 0; i < s.length(); ) {
      Glyph hit = null;
      int n = Math.min(MAX_KEY, s.length() - i);
      for (; n >= 1; n--) {
        hit = DECODE.get(s.substring(i, i + n));
        if (hit != null) break;
      }
      if (hit == null) {
        n = Character.charCount(Character.codePointAt(s, i));
        tokens.add(new Token(s.substring(i, i + n), Kind.OTHER, i));
      } else {
        tokens.add(new Token(hit.unicode, hit.kind, i));
      }
      i += n;
    }

    // Within a cluster Unicode wants phala, then vowel signs, then ঁ ং ঃ.
    for (int i = 0; i < tokens.size(); i++) {
      int j = i;
      while (isTail(kind(tokens, j))) j++;
      if (j > i + 1) Collections.sort(tokens.subList(i, j), (a, b) -> a.kind.compareTo(b.kind));
      i = Math.max(i, j - 1);
    }

    // ি ে ৈ are typed before the consonant but belong after it.
    for (int i = 0; i < tokens.size(); ) {
      Token tok = tokens.get(i);
      if (tok.kind != Kind.PRE || tok.moved) {
        i++;
        continue;
      }
      if (kind(tokens, i + 1) != Kind.CONS) {
        if (strict) {
          throw new IllegalArgumentException("Vowel sign without a consonant at index " + tok.at);
        }
        i++;
        continue;
      }
      int end = i + 2;
      while (true) {
        while (kind(tokens, end) == Kind.PHALA) end++;
        if (kind(tokens, end) != Kind.HAS || kind(tokens, end + 1) != Kind.CONS) break;
        end += 2;
      }
      tok.moved = true;
      Collections.rotate(tokens.subList(i, end), -1);
    }

    // The reph is typed after the consonant but is written before the whole cluster.
    for (int r = 0; r < tokens.size(); r++) {
      Token tok = tokens.get(r);
      if (tok.kind != Kind.REPH) continue;
      int p = r - 1;
      while (kind(tokens, p) == Kind.MOD
          || kind(tokens, p) == Kind.POST
          || kind(tokens, p) == Kind.PRE) p--;
      while (kind(tokens, p) == Kind.PHALA) p--;
      if (kind(tokens, p) != Kind.CONS) {
        if (strict) {
          throw new IllegalArgumentException("Reph without a consonant at index " + tok.at);
        }
        continue;
      }
      while (kind(tokens, p - 1) == Kind.HAS && kind(tokens, p - 2) == Kind.CONS) p -= 2;
      tok.kind = Kind.OTHER;
      Collections.rotate(tokens.subList(p, r + 1), 1);
    }

    StringBuilder out = new StringBuilder();
    for (Token tok : tokens) {
      char c = tok.u.charAt(0);
      if (strict
          && tok.kind == Kind.OTHER
          && c > 0x7f
          && !(c >= '\u0980' && c <= '\u09ff')
          && c != ZWJ
          && c != ZWNJ
          && !tok.u.matches("[" + Data.SPACE + "].*")) {
        throw new IllegalArgumentException(
            "Cannot convert \"" + tok.u + "\" at index " + tok.at);
      }
      out.append(tok.u);
    }
    return Normalizer.normalize(out, Normalizer.Form.NFC);
  }

  /** One Bangla letter cluster, or one other character. */
  private static final class Cluster {
    int at;
    int end;
    boolean bangla;
    boolean vowel;
    boolean reph;
    boolean last;
    final List<String> cons = new ArrayList<>();
    String kars = "";
    String mods = "";
  }

  private static Cluster cluster(String s, int i) {
    Cluster c = new Cluster();
    c.at = i;
    c.end = i + 1;
    if (isVowel(s.charAt(i))) {
      while (at(s, c.end) != 0 && in(MODS, s.charAt(c.end))) c.end++;
      c.vowel = true;
      c.mods = s.substring(i + 1, c.end);
      return c;
    }
    c.reph = s.charAt(i) == RA && at(s, i + 1) == HASANTA && isConsonant(at(s, i + 2));
    int k = c.reph ? i + 2 : i;
    if (!isConsonant(s.charAt(k))) return c;
    c.bangla = true;
    while (true) {
      int from = k++;
      if (at(s, k) == NUKTA) k++;
      c.cons.add(s.substring(from, k));
      int m = k;
      if (at(s, m) == ZWJ && at(s, m + 1) == HASANTA) m++;
      if (at(s, m) != HASANTA) break;
      m++;
      if (at(s, m) == ZWNJ) {
        k = m + 1;
        c.last = true;
        break;
      }
      if (at(s, m) == ZWJ) m++;
      k = m;
      if (!isConsonant(at(s, k))) {
        c.last = true;
        break;
      }
    }
    if (!c.last) {
      int from = k;
      while (k < s.length() && in(PRE + POST + SPLIT, s.charAt(k))) k++;
      c.kars = s.substring(from, k);
      from = k;
      while (k < s.length() && in(MODS, s.charAt(k))) k++;
      c.mods = s.substring(from, k);
    }
    c.end = k;
    return c;
  }

  private static String fix(StringBuilder part) {
    String s = part.toString();
    for (List<String> f : FIXES) s = s.replace(f.get(0), f.get(1));
    part.setLength(0);
    return s;
  }

  private static IllegalArgumentException bad(String what, int at) {
    return new IllegalArgumentException("Cannot convert " + what + " at index " + at);
  }

  /** The Bijoy keys for a letter. Letters without any stay, or throw when strict. */
  private static String glyph(String letter, boolean strict, int at) {
    String g = ENCODE.get(letter);
    if (g == null && strict) throw bad("\"" + letter + "\"", at);
    return g == null ? letter : g;
  }

  /** Convert Unicode Bangla to Bijoy text, for print shops and old Word workflows. */
  public static String fromUnicode(String text) {
    return fromUnicode(text, false, true);
  }

  /**
   * @param strict throw an IllegalArgumentException on Bangla text that cannot be converted
   * @param keepLatin false throws on English letters, which Bijoy fonts show as Bangla
   */
  public static String fromUnicode(String text, boolean strict, boolean keepLatin) {
    String s = Normalizer.normalize(text, Normalizer.Form.NFC);
    StringBuilder out = new StringBuilder();
    StringBuilder seg = new StringBuilder();
    boolean wordStart = true;
    Cluster c;
    for (int i = 0; i < s.length(); i = c.end) {
      c = cluster(s, i);
      char first = s.charAt(i);
      String one = String.valueOf(first);
      if (!c.bangla && !c.vowel) {
        out.append(fix(seg));
        wordStart = true;
        if (first >= '০' && first <= '৯') {
          out.append((char) ('0' + first - '০'));
        } else if (first == '\u0965') {
          out.append("||");
        } else if (first == ZWJ || first == ZWNJ) {
          continue;
        } else if (ENCODE.containsKey(one)) {
          out.append(ENCODE.get(one));
        } else if (!keepLatin && one.matches("[A-Za-z]")) {
          throw bad("Latin letter \"" + one + "\"", i);
        } else if (strict && first >= '\u0980' && first <= '\u09ff') {
          throw bad("\"" + one + "\"", i);
        } else {
          out.append(first);
        }
        continue;
      }
      String e = wordStart ? "\u2020" : "\u2021";
      String ai = wordStart ? "\u02c6" : "\u2030";
      wordStart = false;
      if (c.vowel) {
        seg.append(glyph(one, strict, i));
      } else {
        String kars = c.kars;
        String whole = String.join("\u09cd", c.cons);
        String body = kars.isEmpty() ? null : ENCODE.get(whole + kars.charAt(0));
        if (body != null) kars = kars.substring(1);
        else body = body(c, s.substring(i, c.end).indexOf(ZWJ) >= 0, strict);
        StringBuilder post = new StringBuilder();
        for (char k : kars.toCharArray()) {
          if (in(SPLIT, k)) {
            seg.append(e);
            post.append(ENCODE.get(k == '\u09cb' ? "\u09be" : "\u09d7"));
          } else if (k == '\u09c7') {
            seg.append(e);
          } else if (k == '\u09c8') {
            seg.append(ai);
          } else if (in(PRE, k)) {
            seg.append(ENCODE.get(String.valueOf(k)));
          } else {
            post.append(glyph(String.valueOf(k), strict, i));
          }
        }
        seg.append(body);
        if (c.reph) seg.append(ENCODE.get("\u09b0\u09cd"));
        seg.append(post);
      }
      for (char m : c.mods.toCharArray()) seg.append(ENCODE.get(String.valueOf(m)));
      if (c.last) seg.append(ENCODE.get("\u09cd"));
    }
    return out.append(fix(seg)).toString();
  }

  private static String body(Cluster c, boolean zwj, boolean strict) {
    StringBuilder out = new StringBuilder();
    List<String> cons = c.cons;
    int used;
    for (int i = 0; i < cons.size(); i += used) {
      String glyph = null;
      used = 1;
      boolean raYa =
          zwj
              && cons.get(i).equals(String.valueOf(RA))
              && i + 1 < cons.size()
              && cons.get(i + 1).equals(String.valueOf(YA));
      if (raYa) {
        glyph = ENCODE.get("" + RA + ZWJ + HASANTA + YA);
        used = 2;
      }
      for (int n = Math.min(cons.size() - i, 4); n >= 2 && glyph == null; n--) {
        glyph = ENCODE.get(String.join("\u09cd", cons.subList(i, i + n)));
        used = n;
      }
      boolean join = i > 0;
      if (glyph == null) {
        used = 1;
        String letter = cons.get(i);
        boolean phala =
            join && (letter.equals(String.valueOf(RA)) || letter.equals(String.valueOf(YA)));
        glyph = ENCODE.get(phala ? HASANTA + letter : letter);
        if (glyph == null) glyph = glyph(letter, strict, c.at);
        join = join && !phala;
      }
      if (join) out.append(ENCODE.get("\u09cd"));
      out.append(glyph);
    }
    return out.toString();
  }
}
