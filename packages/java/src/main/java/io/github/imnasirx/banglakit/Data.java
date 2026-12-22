package io.github.imnasirx.banglakit;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The tables shared with the TypeScript, Python and PHP packages, and a few text helpers. */
final class Data {
  /** What JavaScript calls white space, for use inside a character class. */
  static final String SPACE =
      "\\t\\n\\x0B\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";

  private static final Pattern ENDS = Pattern.compile("\\A[" + SPACE + "]+|[" + SPACE + "]+\\z");
  private static final Map<String, Object> ALL = load();

  private Data() {}

  private static Map<String, Object> load() {
    try (InputStream in = Data.class.getResourceAsStream("data.json")) {
      if (in == null) throw new IllegalStateException("data.json is missing from the jar");
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buffer = new byte[8192];
      for (int n = in.read(buffer); n >= 0; n = in.read(buffer)) out.write(buffer, 0, n);
      return map(new Json(new String(out.toByteArray(), StandardCharsets.UTF_8)).read());
    } catch (IOException e) {
      throw new IllegalStateException("data.json cannot be read", e);
    }
  }

  static Object get(String part) {
    return ALL.get(part);
  }

  /** The data file is ours, so its shape is known. */
  @SuppressWarnings("unchecked")
  static <T> Map<String, T> map(Object value) {
    return (Map<String, T>) value;
  }

  @SuppressWarnings("unchecked")
  static <T> List<T> list(Object value) {
    return (List<T>) value;
  }

  static String trim(String text) {
    return ENDS.matcher(text).replaceAll("");
  }

  /** The characters of a text, with a surrogate pair as one. */
  static List<String> chars(String text) {
    List<String> out = new ArrayList<>(text.length());
    for (int i = 0; i < text.length(); ) {
      int n = Character.charCount(text.codePointAt(i));
      out.add(text.substring(i, i + n));
      i += n;
    }
    return out;
  }

  static String swap(Pattern pattern, String text, Function<Matcher, String> fn) {
    Matcher m = pattern.matcher(text);
    StringBuffer out = new StringBuffer();
    while (m.find()) m.appendReplacement(out, Matcher.quoteReplacement(fn.apply(m)));
    return m.appendTail(out).toString();
  }

  /** A small JSON reader, so that the package needs no other library. */
  static final class Json {
    private final String s;
    private int at;

    Json(String s) {
      this.s = s;
    }

    Object read() {
      char c = next();
      switch (c) {
        case '{':
          Map<String, Object> map = new LinkedHashMap<>();
          at++;
          while (next() != '}') {
            if (s.charAt(at) == ',') at++;
            next();
            String key = string();
            next();
            at++; // the colon
            map.put(key, read());
          }
          at++;
          return map;
        case '[':
          List<Object> list = new ArrayList<>();
          at++;
          while (next() != ']') {
            if (s.charAt(at) == ',') at++;
            list.add(read());
          }
          at++;
          return list;
        case '"':
          return string();
        case 't':
          at += 4;
          return true;
        case 'f':
          at += 5;
          return false;
        case 'n':
          at += 4;
          return null;
        default:
          int start = at;
          while (at < s.length() && "+-.0123456789eE".indexOf(s.charAt(at)) >= 0) at++;
          return new BigDecimal(s.substring(start, at));
      }
    }

    /** Moves to the next character that is not a space, and returns it. */
    private char next() {
      while (s.charAt(at) <= ' ') at++;
      return s.charAt(at);
    }

    private String string() {
      StringBuilder out = new StringBuilder();
      at++;
      for (char c = s.charAt(at++); c != '"'; c = s.charAt(at++)) {
        if (c != '\\') {
          out.append(c);
          continue;
        }
        char e = s.charAt(at++);
        int k = "nrtbf".indexOf(e);
        if (e == 'u') {
          out.append((char) Integer.parseInt(s.substring(at, at + 4), 16));
          at += 4;
        } else {
          out.append(k >= 0 ? "\n\r\t\b\f".charAt(k) : e);
        }
      }
      return out.toString();
    }
  }
}
