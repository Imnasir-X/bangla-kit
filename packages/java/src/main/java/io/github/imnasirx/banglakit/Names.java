package io.github.imnasirx.banglakit;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Compare names of people across Bangla and English letters.
 *
 * <p>This follows packages/core/src/names.ts step by step, so every language gives the same score.
 * Change that file first, then this one: the shared cases in spec/cases check both.
 */
public final class Names {
  private static final char HASANTA = '\u09cd';
  private static final char NUKTA = '\u09bc';
  private static final int MAX_LENGTH = 300;
  private static final int MAX_WORDS = 12;
  /** Words below this are not paired at all. */
  private static final int KEEP = 62;
  /** Joined words below this are not paired. */
  private static final int JOIN = 85;
  /** Words from this up count as spellings of one name. */
  private static final int SAME = 87;

  private static final int SEEN_LIMIT = 20000;
  private static final String VOWELS = "aeiou*+";
  private static final String IGNORED = "'\u2019\u2018`\u2060\ufeff\u00ad";
  private static final Pattern RUNS =
      Pattern.compile("[\\u0980-\\u09ff]+|[^\\u0980-\\u09ff]+");

  private static final Map<String, Object> T = Data.map(Data.get("names"));
  private static final Map<String, String> ACCENTS = Data.map(T.get("accents"));
  private static final Map<String, String> LETTERS = Data.map(T.get("letterNames"));
  private static final Map<String, String> BN_SOUNDS = Data.map(T.get("bnSounds"));
  private static final List<List<String>> LATIN_SOUNDS = Data.list(T.get("latinSounds"));
  private static final Map<String, Number> COSTS = Data.map(T.get("soundCosts"));
  private static final Map<String, String> COARSE = Data.map(T.get("coarse"));
  private static final Set<String> SETS = new HashSet<>(Data.<String>list(T.get("initialSets")));
  private static final Set<String> TITLES = cleaned("titles");
  private static final Set<String> LATE = cleaned("late");
  private static final Map<String, Object[]> CLASSES = new HashMap<>();
  private static final Map<String, List<Word>> SEEN = new ConcurrentHashMap<>();

  static {
    for (Map<String, Object> c : Data.<Map<String, Object>>list(T.get("classes"))) {
      Object[] cls = {c.get("id"), ((Number) c.get("weight")).intValue()};
      for (String form : Data.<String>list(c.get("forms"))) CLASSES.put(clean(form), cls);
    }
  }

  private Names() {}

  private static Set<String> cleaned(String part) {
    Set<String> out = new HashSet<>();
    for (String s : Data.<String>list(T.get(part))) out.add(clean(s));
    return out;
  }

  public static final class Reason {
    /** spelling, similar, initial, joined, order, missing, prefix-conflict or late */
    public final String code;
    /** The words in the first name, or empty. */
    public final String a;
    /** The words in the second name, or empty. */
    public final String b;
    public final int score;

    private Reason(String code, String a, String b, int score) {
      this.code = code;
      this.a = a;
      this.b = b;
      this.score = score;
    }
  }

  public static final class Match {
    /** 0 to 100. It ranks pairs. It is not a probability. */
    public final int score;
    /** match, review or different */
    public final String verdict;
    public final List<Reason> reasons;

    private Match(int score, String verdict, List<Reason> reasons) {
      this.score = score;
      this.verdict = verdict;
      this.reasons = Collections.unmodifiableList(reasons);
    }
  }

  private static final class Word {
    final String text;
    final String sound;
    final String cls;
    final int weight;
    /** The sound this letter stands for, or 0 when the word is not an initial. */
    final char initial;

    Word(String text, String sound, String cls, int weight, char initial) {
      this.text = text;
      this.sound = sound;
      this.cls = cls;
      this.weight = weight;
      this.initial = initial;
    }

    static Word initial(String text, String letter) {
      String sound = soundOf(letter);
      return new Word(text, sound, "", 20, at(sound, 0));
    }
  }

  private static final class Pair {
    final int i;
    final int ni;
    final int j;
    final int nj;
    final int score;
    final String code;

    Pair(int i, int ni, int j, int nj, int score, String code) {
      this.i = i;
      this.ni = ni;
      this.j = j;
      this.nj = nj;
      this.score = score;
      this.code = code;
    }
  }

  private static final class Parsed {
    List<Word> words = new ArrayList<>();
    boolean late;
  }

  private static char at(CharSequence s, int i) {
    return i >= 0 && i < s.length() ? s.charAt(i) : 0;
  }

  private static boolean isBn(char c) {
    return c >= '\u0980' && c <= '\u09ff';
  }

  private static boolean isVowel(char c) {
    return VOWELS.indexOf(c) >= 0;
  }

  /** One spelling per letter, lower case, without marks that do not change a name. */
  private static String clean(String input) {
    String s = input.toLowerCase(Locale.ROOT);
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      char next = at(s, i + 1);
      String accent;
      if (c == '\u09dc') {
        out.append('ড').append(NUKTA);
      } else if (c == '\u09dd') {
        out.append('ঢ').append(NUKTA);
      } else if (c == '\u09df') {
        out.append('য').append(NUKTA);
      } else if (c == '\u09c7' && next == '\u09be') {
        out.append('\u09cb');
        i++;
      } else if (c == '\u09c7' && next == '\u09d7') {
        out.append('\u09cc');
        i++;
      } else if (c == '\u0985' && next == '\u09be') {
        out.append('আ');
        i++;
      } else if (c == '\u0981') {
        continue;
      } else if (c == ':' && i > 0 && isBn(s.charAt(i - 1))) {
        out.append('\u0983');
      } else if ((c >= 'a' && c <= 'z') || (isBn(c) && !(c >= '\u09e4' && c <= '\u09ef'))) {
        out.append(c);
      } else if ((accent = ACCENTS.get(String.valueOf(c))) != null) {
        out.append(accent);
      } else if (IGNORED.indexOf(c) < 0
          && !(c >= '\u0300' && c <= '\u036f')
          && !(c >= '\u200b' && c <= '\u200f')) {
        out.append(' ');
      }
    }
    return out.toString();
  }

  /** এ কে এম, একেএম and এ.কে.এম. all become "akm". */
  private static String letterNames(String word) {
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < word.length(); ) {
      String hit = "";
      for (String name : LETTERS.keySet()) {
        if (name.length() > hit.length() && word.startsWith(name, i)) hit = name;
      }
      if (hit.isEmpty()) return "";
      out.append(LETTERS.get(hit));
      i += hit.length();
    }
    return out.toString();
  }

  private static boolean isConsonant(char c) {
    return (c >= '\u0995' && c <= '\u09b9') || c == '\u09ce' || c == '\u09f0' || c == '\u09f1';
  }

  private static char last(CharSequence s) {
    return at(s, s.length() - 1);
  }

  private static String bnSound(String w) {
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < w.length(); i++) {
      char c = w.charAt(i);
      boolean start = out.length() == 0;
      if (isConsonant(c)) {
        int prev = i - 1;
        boolean nukta = at(w, i + 1) == NUKTA;
        if (nukta) i++;
        boolean joined = at(w, prev) == HASANTA;
        char next = at(w, i + 1);
        char before = joined ? at(w, prev - 1) : 0;
        if (joined && !nukta && c == 'য' && before != 'র') {
          out.append('Y');
        } else if (joined && !nukta && c == 'ব' && before != 'ব' && before != 'ম' && before != 'র') {
          out.append('W');
        } else if (joined && !nukta && c == 'ষ' && last(out) == 'K') {
          // ক্ষ is a kh sound
        } else if (joined && !nukta && c == 'গ' && last(out) == 'X') {
          // ঙ্গ is a plain ng
        } else if (joined && !nukta && c == 'ঞ' && last(out) == 'J') {
          out.setLength(out.length() - 1);
          out.append("GY");
        } else if (nukta && c == 'য') {
          boolean glide = next >= '\u09be' && next <= '\u09cc';
          char two = at(w, i - 2);
          if (glide && (two == '\u09cb' || two == 'ও' || two == 'উ')) {
            out.setLength(Math.max(0, out.length() - 1));
            out.append("*W");
            continue;
          }
          if (!glide) {
            out.append(next == 0 || isConsonant(next) ? 'i' : 'Y');
            continue;
          }
          out.append('Y');
        } else {
          String sound = nukta ? BN_SOUNDS.get("" + c + NUKTA) : null;
          if (sound == null) sound = BN_SOUNDS.get(String.valueOf(c));
          if (sound != null) out.append(sound);
        }
        if (isConsonant(next) || next == '\u0982' || next == '\u0983') {
          out.append('*');
        } else if (next == 0 && joined) {
          out.append('*');
        } else if (next == 0 && isConsonant(at(w, prev))) {
          out.append(at(w, prev - 1) == HASANTA ? '*' : '+');
        } else if (next >= '\u0985' && next <= '\u0994') {
          out.append('*');
        }
        continue;
      }
      char n1 = at(w, i + 1);
      char n2 = at(w, i + 2);
      if (c == 'ই' && start && n1 == 'উ') {
        out.append("Yu");
        i++;
      } else if (c == 'ই' && start && n1 == 'য' && n2 == NUKTA) {
        out.append('Y');
        i += 2;
      } else if (c == 'ও' && start && n1 == 'য' && n2 == NUKTA) {
        out.append('W');
        i += 2;
      } else if ((c == 'অ' || c == 'এ') && n1 == HASANTA && n2 == 'য') {
        out.append('a');
        i += at(w, i + 3) == '\u09be' ? 3 : 2;
      } else {
        String sound = BN_SOUNDS.get(String.valueOf(c));
        if (sound != null) out.append(sound);
      }
    }
    return out.toString();
  }

  private static boolean isLatinVowel(char c) {
    return c != 0 && "aeiou".indexOf(c) >= 0;
  }

  private static String latinSound(String w) {
    StringBuilder out = new StringBuilder();
    int i = 0;
    if (w.startsWith("eu") || w.startsWith("iu") || w.startsWith("yu")) {
      out.append("Yu");
      i = 2;
    } else if (w.startsWith("ea") || w.startsWith("ia")) {
      out.append("Ya");
      i = 2;
    }
    while (i < w.length()) {
      char c = w.charAt(i);
      char next = at(w, i + 1);
      char prev = at(w, i - 1);
      if (c == 'y' && !isLatinVowel(next)) {
        out.append('i');
        i++;
      } else if (c == 'w' && !isLatinVowel(next) && (prev == 'o' || prev == 'a')) {
        out.setLength(Math.max(0, out.length() - 1));
        out.append("ou");
        i++;
      } else if (c == 'a' && next == 'u' && !isLatinVowel(at(w, i + 2))) {
        String rest = w.substring(i + 2);
        out.append(rest.equals("l") || rest.equals("r") || rest.startsWith("dd") ? "au" : "ou");
        i += 2;
      } else if (c == 'c' && (next == 'e' || next == 'i' || next == 'y')) {
        out.append('S');
        i++;
      } else {
        for (List<String> pair : LATIN_SOUNDS) {
          if (w.startsWith(pair.get(0), i)) {
            out.append(pair.get(1));
            i += pair.get(0).length();
            break;
          }
        }
      }
    }
    return out.toString();
  }

  /** Doubled sounds count once. */
  private static String squeeze(String s) {
    StringBuilder out = new StringBuilder();
    for (char c : s.toCharArray()) {
      char last = last(out);
      if (c == last || (c == 'Q' && last == 'C') || (c == 'G' && last == 'X')) continue;
      if (last == '*' && "DFR".indexOf(c) >= 0 && at(out, out.length() - 2) == c) {
        out.setLength(out.length() - 1);
        continue;
      }
      out.append(c);
    }
    return out.toString();
  }

  private static String soundOf(String text) {
    StringBuilder out = new StringBuilder();
    Matcher m = RUNS.matcher(text);
    while (m.find()) out.append(isBn(m.group().charAt(0)) ? bnSound(m.group()) : latinSound(m.group()));
    return squeeze(out.toString());
  }

  /** The initials in a word: এ, একেএম, A, AKM, SM. Empty when it is an ordinary word. */
  private static String initialsOf(String text) {
    if (isBn(text.charAt(0))) {
      String letters = letterNames(text);
      if (letters.isEmpty() && text.length() == 1) return text;
      return letters.length() != 2 || text.charAt(0) == 'এ' ? letters : "";
    }
    if (text.length() == 1 || SETS.contains(text)) return text;
    if (text.length() > 4) return "";
    for (char c : text.toCharArray()) if ("aeiouy".indexOf(c) >= 0) return "";
    return text;
  }

  private static List<Word> wordsOf(String text) {
    List<Word> words = SEEN.get(text);
    if (words == null) {
      words = readWord(text);
      if (SEEN.size() >= SEEN_LIMIT) SEEN.clear();
      SEEN.put(text, words);
    }
    return words;
  }

  private static List<Word> readWord(String text) {
    Object[] cls = CLASSES.get(text);
    if (cls != null) {
      return Collections.singletonList(
          new Word(text, soundOf(text), (String) cls[0], (Integer) cls[1], (char) 0));
    }
    String letters = initialsOf(text);
    if (letters.length() == 1) return Collections.singletonList(Word.initial(text, letters));
    if (letters.isEmpty()) {
      return Collections.singletonList(new Word(text, soundOf(text), "", 100, (char) 0));
    }
    List<Word> out = new ArrayList<>();
    for (String l : Data.chars(letters)) out.add(Word.initial(l, l));
    return out;
  }

  private static Parsed parse(String input) {
    if (input.length() > MAX_LENGTH) {
      throw new IllegalArgumentException("A name can have at most " + MAX_LENGTH + " characters");
    }
    Parsed out = new Parsed();
    for (String part : clean(input).split(" ")) {
      if (part.isEmpty() || TITLES.contains(part)) continue;
      if (LATE.contains(part)) {
        out.late = true;
        continue;
      }
      int cut = part.indexOf('\u0983');
      if (cut > 0 && cut + 1 < part.length()) {
        String head = part.substring(0, cut + 1);
        if (TITLES.contains(head)) {
          part = part.substring(cut + 1);
        } else if (CLASSES.containsKey(head)) {
          out.words.addAll(wordsOf(head));
          part = part.substring(cut + 1);
        }
      }
      for (Word w : wordsOf(part)) if (!w.sound.isEmpty()) out.words.add(w);
    }
    out.words = out.words.subList(0, Math.min(MAX_WORDS, out.words.size()));
    return out;
  }

  /** Cost of a sound that only one side has. */
  private static int gap(String s, int i) {
    char c = s.charAt(i);
    boolean last = i == s.length() - 1;
    if (c == '*' || c == '+') return 0;
    // Karim and Karima are two people: a final a is not a spelling choice.
    if (last && c == 'a' && i > 0 && !isVowel(s.charAt(i - 1))) return 150;
    if (isVowel(c)) return last ? 25 : 30;
    if (c == 'H') return !last && isVowel(s.charAt(i + 1)) ? 30 : 10;
    if (c == 'Y') return 15;
    if (c == 'W') return 25;
    return i == 0 ? 180 : 100;
  }

  /** The cost of a known pair of close sounds, or -1. */
  private static int cost(char x, char y) {
    Number c = COSTS.get(x < y ? "" + x + y : "" + y + x);
    return c == null ? -1 : c.intValue();
  }

  private static int change(char x, char y, boolean first) {
    if (x == y) return 0;
    int c = cost(x, y);
    if (c < 0) c = isVowel(x) != isVowel(y) ? 160 : 100;
    return first && c >= 40 && !isVowel(x) ? c * 2 : c;
  }

  private static int size(String s) {
    int n = 0;
    for (char c : s.toCharArray()) {
      if (c == '*' || c == '+') n += 10;
      else if (isVowel(c)) n += 40;
      else n += c == 'H' || c == 'Y' || c == 'W' ? 60 : 100;
    }
    return n;
  }

  /** 0 to 100 for two sound codes. It stops with 0 as soon as the score cannot reach least. */
  private static int soundScore(String a, String b, int least) {
    if (a.equals(b)) return 100;
    if (a.isEmpty() || b.isEmpty()) return 0;
    int n = b.length();
    int size = Math.max(size(a), size(b));
    int[] gaps = new int[n];
    int[] row = new int[n + 1];
    for (int j = 0; j < n; j++) {
      gaps[j] = gap(b, j);
      row[j + 1] = row[j] + gaps[j];
    }
    for (int i = 0; i < a.length(); i++) {
      int g = gap(a, i);
      int[] next = new int[n + 1];
      next[0] = row[0] + g;
      int low = next[0];
      for (int j = 0; j < n; j++) {
        int same = row[j] + change(a.charAt(i), b.charAt(j), i == 0 && j == 0);
        next[j + 1] = Math.min(same, Math.min(row[j + 1] + g, next[j] + gaps[j]));
        low = Math.min(low, next[j + 1]);
      }
      if (low * 160 >= (101 - least) * size) return 0;
      row = next;
    }
    int score = 100 - row[n] * 160 / size;
    return score < least ? 0 : score;
  }

  /** Compares two words. The indexes stay 0 here: align() fills them in. */
  private static Pair wordScore(Word a, Word b, boolean turned) {
    if (a.text.equals(b.text)) return score(100, "same");
    if (!a.cls.isEmpty() && a.cls.equals(b.cls)) return score(100, "spelling");
    if ((a.cls.equals("md") && b.cls.equals("mst")) || (a.cls.equals("mst") && b.cls.equals("md"))) {
      return score(0, "similar");
    }
    if (a.initial != 0 || b.initial != 0) {
      char x = a.initial != 0 ? a.initial : a.sound.charAt(0);
      char y = b.initial != 0 ? b.initial : b.sound.charAt(0);
      if (a.initial != 0 && b.initial != 0) return score(x == y ? 100 : 0, "spelling");
      if (turned) return score(0, "initial");
      int cost = x == y ? 0 : cost(x, y);
      return score(cost >= 0 && cost <= 20 ? 90 : 0, "initial");
    }
    // Two words from different known lists are different names, however close they sound.
    if (!a.cls.isEmpty() && !b.cls.isEmpty()) return score(0, "similar");
    int score = soundScore(a.sound, b.sound, KEEP);
    return score(score, score >= SAME ? "spelling" : "similar");
  }

  private static Pair score(int score, String code) {
    return new Pair(0, 1, 0, 1, score, code);
  }

  private static int weight(List<Word> words, int from, int n) {
    int sum = 0;
    for (int k = from; k < from + n; k++) sum += words.get(k).weight;
    return sum;
  }

  private static String text(List<Word> words, int from, int n) {
    StringBuilder out = new StringBuilder();
    for (Word w : words.subList(from, from + n)) out.append(out.length() > 0 ? " " : "").append(w.text);
    return out.toString();
  }

  private static String joinSound(List<Word> words) {
    StringBuilder out = new StringBuilder();
    for (Word w : words) out.append(w.sound);
    return squeeze(out.toString());
  }

  private static int joinScore(List<Word> words, Word one) {
    if (one.initial != 0) return 0;
    for (Word w : words) if (w.initial != 0) return 0;
    String sound = joinSound(words);
    // Far apart in length means far apart in sound. This check saves most of the work.
    return Math.abs(sound.length() - one.sound.length()) > 4 ? 0 : soundScore(sound, one.sound, JOIN);
  }

  /** The best way to pair the words of two names, keeping their order. */
  private static final class Alignment {
    private static final Pair NONE = new Pair(0, 0, 0, 0, 0, "");
    final List<Word> a;
    final List<Word> b;
    final int[][] gains;
    /** The last step to each cell. Its code is empty when it skips a word. */
    private final Pair[][] steps;

    int gain;
    final List<Pair> pairs = new ArrayList<>();

    /** moved is 'a' or 'b' when the first word of that side came from its end, else 0. */
    Alignment(List<Word> a, List<Word> b, char moved) {
      // A moved word has no neighbour to join.
      int lowA = moved == 'a' ? 1 : 0;
      int lowB = moved == 'b' ? 1 : 0;
      this.a = a;
      this.b = b;
      gains = new int[a.size() + 1][b.size() + 1];
      steps = new Pair[a.size() + 1][b.size() + 1];
      for (int i = 0; i <= a.size(); i++) {
        for (int j = 0; j <= b.size(); j++) {
          if (i > 0 && j > 0) {
            Pair p = wordScore(a.get(i - 1), b.get(j - 1), moved != 0);
            if (p.score >= KEEP) take(i, j, 1, 1, p.score, p.code);
          }
          // Two or three words on one side against one on the other: নুর উদ্দিন and Nuruddin.
          for (int n = 2; n <= 3; n++) {
            if (i >= n + lowA && j >= 1) {
              int s = joinScore(a.subList(i - n, i), b.get(j - 1));
              if (s >= JOIN) take(i, j, n, 1, s, "joined");
            }
            if (j >= n + lowB && i >= 1) {
              int s = joinScore(b.subList(j - n, j), a.get(i - 1));
              if (s >= JOIN) take(i, j, 1, n, s, "joined");
            }
          }
          if (i > 0) take(i, j, 1, 0, 0, "");
          if (j > 0) take(i, j, 0, 1, 0, "");
          if (steps[i][j] == null) steps[i][j] = NONE;
        }
      }
      int i = a.size();
      int j = b.size();
      gain = gains[i][j];
      while (i > 0 || j > 0) {
        Pair p = steps[i][j];
        if (!p.code.isEmpty()) pairs.add(p);
        i = p.i;
        j = p.j;
      }
      Collections.reverse(pairs);
    }

    private void take(int i, int j, int ni, int nj, int score, String code) {
      int gain = gains[i - ni][j - nj];
      if (score > 0) gain += (weight(a, i - ni, ni) + weight(b, j - nj, nj)) * score;
      if (steps[i][j] == null || gain > gains[i][j]) {
        gains[i][j] = gain;
        steps[i][j] = new Pair(i - ni, ni, j - nj, nj, score, code);
      }
    }

    boolean leavesWordsOnBothSides() {
      int na = 0;
      int nb = 0;
      for (Pair p : pairs) {
        na += p.ni;
        nb += p.nj;
      }
      return na < a.size() && nb < b.size();
    }
  }

  private static List<Word> turn(List<Word> words) {
    List<Word> out = new ArrayList<>(words);
    Collections.rotate(out, 1);
    return out;
  }

  /**
   * Compare two names of people, in Bangla or English letters, and say why.
   *
   * <p>The score ranks pairs. It is not a probability, and two people can share a name. Use it to
   * sort records for a person to check, together with a date of birth or an ID number. Do not use it
   * alone to accept or refuse anyone.
   */
  public static Match match(String a, String b) {
    return match(a, b, 88, 70);
  }

  /**
   * @param match lowest score for the verdict "match"
   * @param review lowest score for the verdict "review"
   */
  public static Match match(String a, String b, int match, int review) {
    if (!(0 <= review && review <= match && match <= 100)) {
      throw new IllegalArgumentException("Thresholds need 0 <= review <= match <= 100");
    }
    Parsed pa = parse(a);
    Parsed pb = parse(b);
    List<Reason> reasons = new ArrayList<>();
    if (pa.late != pb.late) {
      reasons.add(new Reason("late", pa.late ? Data.trim(a) : "", pb.late ? Data.trim(b) : "", 0));
    }
    if (pa.words.isEmpty() || pb.words.isEmpty()) return new Match(0, "different", reasons);

    int total = weight(pa.words, 0, pa.words.size()) + weight(pb.words, 0, pb.words.size());
    Alignment best = new Alignment(pa.words, pb.words, (char) 0);
    boolean turned = false;
    // Rahman, Abdur: try moving the last word to the front, on either side.
    if (best.leavesWordsOnBothSides()) {
      Alignment[] others = {
        new Alignment(turn(pa.words), pb.words, 'a'), new Alignment(pa.words, turn(pb.words), 'b')
      };
      for (Alignment other : others) {
        other.gain -= total * 5;
        if (other.gain > best.gain) {
          best = other;
          turned = true;
        }
      }
    }
    int score = Math.max(0, best.gain) / total;

    List<Word> onlyA = new ArrayList<>(best.a);
    List<Word> onlyB = new ArrayList<>(best.b);
    for (Pair p : best.pairs) {
      for (int k = 0; k < p.ni; k++) onlyA.set(p.i + k, null);
      for (int k = 0; k < p.nj; k++) onlyB.set(p.j + k, null);
      if (!p.code.equals("same")) {
        reasons.add(
            new Reason(p.code, text(best.a, p.i, p.ni), text(best.b, p.j, p.nj), p.score));
      }
    }
    onlyA.removeAll(Collections.singleton(null));
    onlyB.removeAll(Collections.singleton(null));
    for (Word w : onlyA) reasons.add(new Reason("missing", w.text, "", 0));
    for (Word w : onlyB) reasons.add(new Reason("missing", "", w.text, 0));
    if (turned) reasons.add(new Reason("order", "", "", 0));
    String[][] opposite = {{"md", "mst"}, {"mst", "md"}};
    for (String[] pair : opposite) {
      String x = withClass(onlyA, pair[0]);
      String y = withClass(onlyB, pair[1]);
      if (x != null && y != null) {
        reasons.add(new Reason("prefix-conflict", x, y, 0));
        score = Math.min(score, match - 1);
      }
    }
    score = Math.max(0, score);
    String verdict = score < review ? "different" : "review";
    if (score >= match && certain(best, onlyA, onlyB)) verdict = "match";
    return new Match(score, verdict, reasons);
  }

  private static String withClass(List<Word> words, String cls) {
    for (Word w : words) if (w.cls.equals(cls)) return w.text;
    return null;
  }

  /**
   * A high score is not enough when a surname is on one side only, or when an initial stands for the
   * word that tells people apart: A. Naser may be Abu, Arif or Akbar.
   */
  private static boolean certain(Alignment best, List<Word> onlyA, List<Word> onlyB) {
    for (Word w : onlyA) if (w.weight >= 50) return false;
    for (Word w : onlyB) if (w.weight >= 50) return false;
    int evidence = 0;
    for (Pair p : best.pairs) {
      int w = Math.max(weight(best.a, p.i, p.ni), weight(best.b, p.j, p.nj));
      boolean initial = p.code.equals("initial");
      if (w >= 50 && (initial || p.score < SAME)) return false;
      if (!initial && w > 20) evidence += w;
    }
    return evidence >= 70;
  }

  private static String key(String sound) {
    StringBuilder out = new StringBuilder();
    for (char c : sound.toCharArray()) {
      if (isVowel(c) || c == 'H' || c == 'Y' || c == 'W') continue;
      String k = COARSE.get(String.valueOf(c));
      char d = k == null ? c : k.charAt(0);
      if (last(out) != d) out.append(d);
    }
    if (out.length() > 0) return out.toString();
    return "~" + squeeze(sound).replace("*", "").replace("+", "");
  }

  /**
   * Keys for finding candidate pairs in a large list. Index each record under its keys, then run
   * {@link #match} only on records that share one. Works across Bangla and English.
   */
  public static List<String> keys(String name) {
    List<Word> real = new ArrayList<>();
    for (Word w : parse(name).words) if (w.initial == 0) real.add(w);
    Set<String> keys = new TreeSet<>();
    boolean rare = false;
    for (Word w : real) {
      if (w.weight >= 90) {
        rare = true;
        keys.add(key(w.sound));
      }
    }
    for (int k = 0; k + 1 < real.size(); k++) {
      if (real.get(k).weight > 20 && real.get(k + 1).weight > 20) {
        keys.add(key(joinSound(real.subList(k, k + 2))));
      }
    }
    if (!rare) {
      for (Word w : real) if (w.weight > 20 || real.size() == 1) keys.add(w.cls);
    }
    return new ArrayList<>(keys);
  }
}
