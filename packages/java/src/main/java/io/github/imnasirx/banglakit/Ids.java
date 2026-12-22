package io.github.imnasirx.banglakit;

import java.util.Calendar;
import java.util.Map;
import java.util.regex.Pattern;

/** Phone and national ID numbers. Format checks only: a well-formed number may not exist. */
public final class Ids {
  private static final Pattern MARKS = Pattern.compile("[" + Data.SPACE + "\\-().]");
  private static final Pattern NID_MARKS = Pattern.compile("[" + Data.SPACE + "\\-]");
  private static final Map<String, String> OPERATORS = Data.map(Data.get("operators"));

  private Ids() {}

  public static final class Phone {
    /** 017XXXXXXXX */
    public final String national;
    /** +88017XXXXXXXX */
    public final String e164;
    public final String prefix;
    /** The operator the prefix was issued to. Numbers can move to another operator. */
    public final String operator;

    private Phone(String national) {
      this.national = national;
      this.e164 = "+88" + national;
      this.prefix = national.substring(0, 3);
      this.operator = OPERATORS.get(prefix);
    }
  }

  public static final class Nid {
    public final String digits;
    /** smart, old or old-with-year */
    public final String kind;
    /** Only for the kind old-with-year, else null. */
    public final Integer birthYear;

    private Nid(String digits, String kind, Integer birthYear) {
      this.digits = digits;
      this.kind = kind;
      this.birthYear = birthYear;
    }
  }

  private static String national(String value) {
    String s = MARKS.matcher(Numbers.toEnglishDigits(value)).replaceAll("");
    if (s.startsWith("+880")) s = s.substring(4);
    else if (s.startsWith("00880")) s = s.substring(5);
    else if (s.startsWith("880") && s.length() == 13) s = s.substring(3);
    if (s.length() == 10 && s.charAt(0) == '1') s = "0" + s;
    return s.matches("01[3-9][0-9]{8}") ? s : null;
  }

  /**
   * Read a Bangladeshi mobile number written in any common way.
   *
   * @throws IllegalArgumentException when the number is not valid
   */
  public static Phone parsePhone(String value) {
    String n = national(value);
    if (n == null) {
      throw new IllegalArgumentException(
          "Not a valid Bangladeshi mobile number: \"" + value + "\"");
    }
    return new Phone(n);
  }

  public static boolean isValidPhone(String value) {
    return national(value) != null;
  }

  /** Check the format of a National ID number. Returns null if the format is wrong. */
  public static Nid parseNid(String value) {
    String d = NID_MARKS.matcher(Numbers.toEnglishDigits(value)).replaceAll("");
    if (!d.matches("[0-9]+")) return null;
    if (d.length() == 10) return new Nid(d, "smart", null);
    if (d.length() == 13) return new Nid(d, "old", null);
    if (d.length() != 17) return null;
    int year = Integer.parseInt(d.substring(0, 4));
    boolean known = year >= 1900 && year <= Calendar.getInstance().get(Calendar.YEAR);
    return known ? new Nid(d, "old-with-year", year) : null;
  }

  public static boolean isValidNid(String value) {
    return parseNid(value) != null;
  }
}
