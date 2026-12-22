package io.github.imnasirx.banglakit;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Convert Bijoy text in Word, Excel and PowerPoint files to Unicode.
 *
 * <p>This follows packages/core/src/office.ts.
 */
public final class Office {
  private static final Pattern LEFTOVER =
      Pattern.compile(
          "[A-Za-z\\u0080-\\u024f\\u02c6\\u02dc\\u2020-\\u2022\\u2030-\\u203a\\u20ac\\u2122\\ufffd]");
  private static final Pattern BANGLA = Pattern.compile("[\\u0980-\\u09ff]");
  private static final Pattern WORDS =
      Pattern.compile("[" + Data.SPACE + "]+|[^" + Data.SPACE + "]+");
  private static final Pattern QUOTED =
      Pattern.compile("\"[^\"]*[^" + Data.SPACE + "\"0-9][^\"]*\"");
  private static final Pattern HEADER_CODE =
      Pattern.compile("&\"([^\",]*)([^\"]*)\"|&[LCR]|&[0-9]+|&K[0-9A-F]{6}|&.|[^&]+");
  private static final List<String> W =
      Arrays.asList(
          "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
          "http://purl.oclc.org/ooxml/wordprocessingml/main");
  private static final List<String> A =
      Arrays.asList(
          "http://schemas.openxmlformats.org/drawingml/2006/main",
          "http://purl.oclc.org/ooxml/drawingml/main");
  private static final List<String> S =
      Arrays.asList(
          "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
          "http://purl.oclc.org/ooxml/spreadsheetml/main");
  private static final List<String> RPR_ORDER =
      Arrays.asList(
          ("rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint "
                  + "noProof snapToGrid vanish webHidden color spacing w kern position sz szCs "
                  + "highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout "
                  + "specVanish oMath rPrChange")
              .split(" "));

  /** Settings for {@link #convert(byte[], Options)}. */
  public static final class Options {
    private String font = "Nirmala UI";
    private final Set<String> bijoyFonts = new HashSet<>();

    /** The font for the converted text. Default Nirmala UI, which Windows has. */
    public Options font(String name) {
      font = name;
      return this;
    }

    /** One more font to treat as Bijoy, besides every name that ends in MJ. */
    public Options bijoyFont(String name) {
      bijoyFonts.add(fontKey(name));
      return this;
    }
  }

  public static final class Result {
    /** The new file. The input is never changed. */
    public final byte[] file;
    /** docx, xlsx or pptx */
    public final String kind;
    /** Number of words that changed. 0 means the file had no Bijoy text. */
    public final int words;
    public final List<String> fonts;
    /** The text of the new file, for a preview or a search index. */
    public final String text;
    /** Words that may not have converted fully, for a person to check. At most 200. */
    public final List<String> check;
    /** What else to look at: numbers, list-numbers, formula-text or symbols, with a count. */
    public final Map<String, Integer> notes;

    private Result(Office job, byte[] file, String kind, String text) {
      this.file = file;
      this.kind = kind;
      this.words = job.words;
      this.fonts = Collections.unmodifiableList(new ArrayList<>(job.fonts));
      this.text = text;
      this.check = Collections.unmodifiableList(new ArrayList<>(job.check));
      this.notes = Collections.unmodifiableMap(job.notes);
    }
  }

  private final Options options;
  private final Map<String, Zip.Entry> parts = new LinkedHashMap<>();
  private final Map<String, Xml> docs = new HashMap<>();
  private final Set<String> changed = new LinkedHashSet<>();
  private int words;
  private final Set<String> fonts = new LinkedHashSet<>();
  private final Set<String> check = new LinkedHashSet<>();
  private final Map<String, Integer> notes = new LinkedHashMap<>();

  /** The prefix of the main namespace in the file being read. */
  private String p = "";

  private Office(List<Zip.Entry> entries, Options options) {
    this.options = options;
    for (Zip.Entry e : entries) parts.put(e.name, e);
  }

  /** SutonnyMJ, SulekhaMJ and the other *MJ fonts hold Bijoy text. *OMJ fonts are Unicode. */
  public static boolean isBijoyFont(String name) {
    String n = fontKey(name);
    return n.endsWith("mj") && !n.endsWith("omj");
  }

  private static String fontKey(String name) {
    return Data.trim(name).toLowerCase(Locale.ROOT);
  }

  /**
   * Convert the Bijoy text in a .docx, .xlsx or .pptx file to Unicode.
   *
   * <p>Only text set in a Bijoy font changes, so English in Arial stays English. BETA: compare the
   * result with the original before you replace it. Save old .doc, .xls and .ppt files as the new
   * type first.
   *
   * @throws IllegalArgumentException when the file is not an Office file, is damaged or has a
   *     password
   */
  public static Result convert(byte[] file) {
    return convert(file, new Options());
  }

  public static Result convert(byte[] file, Options options) {
    if (file.length > 1 && (file[0] & 0xff) == 0xd0 && (file[1] & 0xff) == 0xcf) {
      throw new IllegalArgumentException(
          "This is an old .doc, .xls or .ppt file, or it has a password. "
              + "Save it as .docx, .xlsx or .pptx first");
    }
    List<Zip.Entry> entries = Zip.read(file);
    Office job = new Office(entries, options);
    String kind;
    String text;
    if (job.parts.containsKey("word/document.xml")) {
      kind = "docx";
      text = job.word();
    } else if (job.parts.containsKey("xl/workbook.xml")) {
      kind = "xlsx";
      text = job.excel();
    } else if (job.parts.containsKey("ppt/presentation.xml")) {
      kind = "pptx";
      text = job.slides();
    } else {
      throw new IllegalArgumentException("This is not a .docx, .xlsx or .pptx file");
    }
    for (String name : job.changed) {
      job.parts.get(name).write(job.docs.get(name).write().getBytes(StandardCharsets.UTF_8));
    }
    return new Result(job, Zip.write(entries), kind, text);
  }

  // ---------- shared ----------

  private boolean isBijoy(String name) {
    return name != null && (isBijoyFont(name) || options.bijoyFonts.contains(fontKey(name)));
  }

  private void note(String code) {
    notes.merge(code, 1, Integer::sum);
  }

  private static boolean hasBangla(String text) {
    return BANGLA.matcher(text).find();
  }

  private List<String> names(String pattern) {
    List<String> out = new ArrayList<>();
    for (String n : parts.keySet()) if (n.matches(pattern)) out.add(n);
    return out;
  }

  /** A part of the file, or null when there is none with this name. */
  private Xml xml(String name) {
    Xml doc = docs.get(name);
    if (doc == null && parts.containsKey(name)) {
      doc = Xml.parse(new String(parts.get(name).read(), StandardCharsets.UTF_8));
      docs.put(name, doc);
    }
    return doc;
  }

  /** Convert pieces of one text. A split word is converted whole, into its first piece. */
  private String[] convertPieces(List<Xml> pieces) {
    StringBuilder all = new StringBuilder();
    int[] starts = new int[pieces.size()];
    StringBuilder[] out = new StringBuilder[pieces.size()];
    for (int i = 0; i < starts.length; i++) {
      starts[i] = all.length();
      all.append(pieces.get(i).text());
      out[i] = new StringBuilder();
    }
    int k = 0;
    Matcher m = WORDS.matcher(all);
    while (m.find()) {
      while (k + 1 < starts.length && starts[k + 1] <= m.start()) k++;
      out[k].append(convertWord(m.group()));
    }
    String[] texts = new String[out.length];
    for (int i = 0; i < out.length; i++) texts[i] = out[i].toString();
    return texts;
  }

  private String convertWord(String word) {
    if (Data.trim(word).isEmpty()) return word;
    String made = Bijoy.toUnicode(word);
    if (!made.equals(word)) words++;
    if (check.size() < 200 && LEFTOVER.matcher(made).find()) check.add(made);
    return made;
  }

  private String one(String text) {
    return Data.swap(WORDS, text, m -> convertWord(m.group()));
  }

  private void flush(List<Xml> group, boolean preserve) {
    String[] texts = convertPieces(group);
    for (int i = 0; i < texts.length; i++) group.get(i).setText(texts[i], preserve);
    group.clear();
  }

  /** Joins text and text elements. */
  private static String join(List<?> items) {
    StringBuilder out = new StringBuilder();
    for (Object t : items) out.append(t instanceof Xml ? ((Xml) t).text() : (String) t);
    return out.toString();
  }

  // ---------- Word ----------

  private Xml putInOrder(Xml rpr, String name) {
    Xml el = Xml.find(rpr, p + name);
    if (el != null) return el;
    el = new Xml(p + name, rpr);
    List<String> later = new ArrayList<>();
    for (String n : RPR_ORDER.subList(RPR_ORDER.indexOf(name) + 1, RPR_ORDER.size())) {
      later.add(p + n);
    }
    rpr.insertBefore(el, later);
    return el;
  }

  private String fontOf(Xml rFonts) {
    String first = Xml.attr(rFonts, p + "ascii");
    return first == null ? Xml.attr(rFonts, p + "hAnsi") : first;
  }

  private void setWordFont(Xml rFonts) {
    for (String a : new String[] {"asciiTheme", "hAnsiTheme", "cstheme", "hint"}) {
      rFonts.set(p + a, null);
    }
    for (String a : new String[] {"ascii", "hAnsi", "cs"}) rFonts.set(p + a, options.font);
  }

  /** Finds a run property as Word does: run, character style, paragraph style, defaults. */
  private final class Styles {
    private final Map<String, Xml> byId = new HashMap<>();
    private Xml base;
    private Xml defaults;

    Styles(Xml styles) {
      if (styles == null) return;
      for (Xml s : styles.all(p + "style")) {
        byId.put(s.get(p + "styleId", ""), s);
        String on = s.get(p + "default", "");
        if ((on.equals("1") || on.equals("true")) && "paragraph".equals(s.get(p + "type"))) base = s;
      }
      List<Xml> d = styles.all(p + "rPrDefault");
      if (!d.isEmpty()) defaults = Xml.find(d.get(0), p + "rPr");
    }

    private Xml style(Xml ref) {
      return ref == null ? null : byId.get(ref.get(p + "val", ""));
    }

    private void addChain(List<Xml> places, Xml style) {
      Set<Xml> seen = new HashSet<>();
      while (style != null && seen.add(style)) {
        places.add(Xml.find(style, p + "rPr"));
        style = style(Xml.find(style, p + "basedOn"));
      }
    }

    Xml prop(Xml run, String name) {
      Xml own = Xml.find(run, p + "rPr");
      Xml paragraph = style(Xml.find(run.ancestor(p + "p"), p + "pPr", p + "pStyle"));
      List<Xml> places = new ArrayList<>();
      places.add(own);
      addChain(places, style(Xml.find(own, p + "rStyle")));
      addChain(places, paragraph == null ? base : paragraph);
      places.add(defaults);
      for (Xml rpr : places) {
        Xml hit = Xml.find(rpr, p + name);
        if (hit == null) continue;
        if (!name.equals("rFonts")) return hit;
        for (String a : new String[] {"ascii", "hAnsi", "asciiTheme", "hAnsiTheme"}) {
          if (hit.attrs.containsKey(p + a)) return hit;
        }
      }
      return null;
    }
  }

  private void restyle(Xml run, Styles styles) {
    // Word reads size, bold and italic for Bangla from the "complex script" twins.
    Map<String, String> twins = new LinkedHashMap<>();
    for (String n : new String[] {"b", "i", "sz"}) {
      Xml source = styles.prop(run, n);
      if (source != null) twins.put(n + "Cs", source.get(p + "val"));
    }
    Xml rpr = Xml.find(run, p + "rPr");
    if (rpr == null) {
      rpr = new Xml(p + "rPr", run);
      run.kids.add(0, rpr);
    }
    setWordFont(putInOrder(rpr, "rFonts"));
    for (Map.Entry<String, String> t : twins.entrySet()) {
      putInOrder(rpr, t.getKey()).set(p + "val", t.getValue());
    }
  }

  private static String symbol(String code) {
    if (code == null || !code.matches("[0-9A-Fa-f]{1,6}")) return null;
    int n = Integer.parseInt(code, 16);
    if (n >= 0xf000 && n <= 0xf0ff) n -= 0xf000;
    return n >= 0x20 && n <= 0xff ? String.valueOf(Bijoy.cp1252((char) n)) : null;
  }

  private String word() {
    p = xml("word/document.xml").prefixFor(W);
    if (p == null) throw new IllegalArgumentException("This Word file cannot be read");
    Styles styles = new Styles(xml("word/styles.xml"));
    String text = "";
    for (String name :
        names("word/(document|header\\d*|footer\\d*|footnotes|endnotes|comments)\\.xml")) {
      List<Object> found = new ArrayList<>();
      if (wordPart(xml(name), styles, found)) changed.add(name);
      if (name.equals("word/document.xml")) text = join(found);
    }
    // The styles still name the old font. Change them last, because the runs above read them.
    for (String name : new String[] {"word/styles.xml", "word/numbering.xml"}) {
      if (xml(name) == null) continue;
      for (Xml rFonts : xml(name).all(p + "rFonts")) {
        String font = fontOf(rFonts);
        if (!isBijoy(font)) continue;
        fonts.add(font);
        setWordFont(rFonts);
        changed.add(name);
        Xml label = Xml.find(rFonts.ancestor(p + "lvl"), p + "lvlText");
        if (label == null) continue;
        String old = label.get(p + "val", "");
        Pattern pieces = Pattern.compile("%[0-9]|[^%]+|%");
        label.set(
            p + "val",
            Data.swap(pieces, old, m -> m.group().startsWith("%") ? m.group() : one(m.group())));
        if (Pattern.compile("%[0-9]").matcher(old).find()) note("list-numbers");
      }
    }
    return text;
  }

  /** Converts one part. Adds its text to the list, and returns whether something changed. */
  private boolean wordPart(Xml doc, Styles styles, List<Object> text) {
    boolean any = false;
    List<Xml> group = new ArrayList<>();
    Xml paragraph = null;
    Xml revision = null;
    for (Xml run : doc.all(p + "r")) {
      Xml par = run.ancestor(p + "p");
      // A tracked deletion and the insertion beside it are two texts, not one word.
      Xml change = run.ancestor(p + "del");
      if (change == null) change = run.ancestor(p + "ins");
      if (change != revision) flush(group, true);
      revision = change;
      if (par != paragraph) {
        flush(group, true);
        if (paragraph != null) text.add("\n");
        paragraph = par;
      }
      for (Xml sym : run.children(p + "sym")) {
        if (!isBijoy(sym.get(p + "font"))) continue;
        String ch = symbol(sym.get(p + "char"));
        if (ch == null) {
          note("symbols");
          continue;
        }
        Xml t = new Xml(p + "t", run);
        t.setText(ch, true);
        run.kids.set(run.kids.indexOf(sym), t);
      }
      String font = fontOf(styles.prop(run, "rFonts"));
      String plain = join(run.children(p + "t", p + "delText"));
      boolean bijoy = isBijoy(font) && !hasBangla(plain);
      if (bijoy && !plain.isEmpty()) {
        fonts.add(font);
        restyle(run, styles);
        any = true;
      }
      for (Xml c : run.children()) {
        if (c.tag.equals(p + "t") || c.tag.equals(p + "delText")) {
          if (bijoy) group.add(c);
          else if (!c.text().isEmpty()) flush(group, true);
          if (c.tag.equals(p + "t")) text.add(c);
        } else if (!c.tag.equals(p + "rPr") && !c.tag.equals(p + "lastRenderedPageBreak")) {
          flush(group, true);
          if (c.tag.equals(p + "tab")) text.add("\t");
          if (c.tag.equals(p + "br")) text.add("\n");
        }
      }
    }
    flush(group, true);
    return any;
  }

  // ---------- shapes and text boxes in Excel and PowerPoint ----------

  /** Converts a drawing. Returns its text when something changed, else null. */
  private String drawing(Xml doc, String themeFont) {
    String prefix = doc.prefixFor(A);
    String a = prefix == null ? "a:" : prefix;
    List<String> text = new ArrayList<>();
    boolean any = false;
    for (Xml par : doc.all(a + "p")) {
      List<Xml> group = new ArrayList<>();
      List<Object> line = new ArrayList<>();
      for (Xml r : par.children()) {
        if (!r.tag.equals(a + "r") && !r.tag.equals(a + "fld")) {
          if (r.tag.equals(a + "br")) {
            flush(group, false);
            line.add("\n");
          }
          continue;
        }
        Xml t = Xml.find(r, a + "t");
        if (t == null) continue;
        line.add(t);
        Xml rpr = Xml.find(r, a + "rPr");
        String font = Xml.attr(Xml.find(rpr, a + "latin"), "typeface");
        if (font == null) {
          int level = number(Xml.attr(Xml.find(par, a + "pPr"), "lvl")) + 1;
          String of = a + "lvl" + level + "pPr";
          font =
              Xml.attr(
                  Xml.find(par.parent, a + "lstStyle", of, a + "defRPr", a + "latin"), "typeface");
        }
        if (font == null || font.startsWith("+mn")) font = themeFont;
        String plain = t.text();
        if (!isBijoy(font) || hasBangla(plain)) {
          if (!plain.isEmpty()) flush(group, false);
          continue;
        }
        if (plain.isEmpty()) continue;
        group.add(t);
        fonts.add(font);
        any = true;
        if (rpr == null) {
          rpr = new Xml(a + "rPr", r);
          r.kids.add(0, rpr);
        }
        setDrawingFont(rpr, a, "latin", "ea", "cs", "sym", "hlinkClick", "hlinkMouseOver", "rtl", "extLst");
        setDrawingFont(rpr, a, "cs", "sym", "hlinkClick", "hlinkMouseOver", "rtl", "extLst");
      }
      flush(group, false);
      text.add(join(line));
    }
    for (Xml el : doc.all(a + "latin", a + "cs")) {
      if (isBijoy(el.get("typeface"))) {
        el.attrs.clear();
        el.set("typeface", options.font);
        any = true;
      }
    }
    return any ? String.join("\n", text) : null;
  }

  private void setDrawingFont(Xml rpr, String a, String tag, String... later) {
    Xml el = Xml.find(rpr, a + tag);
    if (el == null) {
      el = new Xml(a + tag, rpr);
      List<String> tags = new ArrayList<>();
      for (String n : later) tags.add(a + n);
      rpr.insertBefore(el, tags);
    }
    el.attrs.clear();
    el.set("typeface", options.font);
  }

  /** A number in an attribute, or 0. */
  private static int number(String s) {
    return s != null && s.matches("[0-9]{1,9}") ? Integer.parseInt(s) : 0;
  }

  private static int slideNumber(String name) {
    return number(name.replaceAll("^.*?([0-9]*)\\.xml$", "$1"));
  }

  private String slides() {
    Xml theme = xml("ppt/theme/theme1.xml");
    List<Xml> minor = theme == null ? new ArrayList<>() : theme.all("a:minorFont");
    String themeFont = minor.isEmpty() ? null : Xml.attr(Xml.find(minor.get(0), "a:latin"), "typeface");
    List<String> names =
        names("ppt/(slides|notesSlides|slideLayouts|slideMasters|charts|diagrams)/[^/]+\\.xml");
    names.sort(Comparator.comparingInt(Office::slideNumber));
    List<String> text = new ArrayList<>();
    for (String name : names) {
      String out = drawing(xml(name), themeFont);
      if (out == null) continue;
      changed.add(name);
      if (name.startsWith("ppt/slides/")) text.add(out);
    }
    return String.join("\n\n", text);
  }

  // ---------- Excel ----------

  /** The text element of a child of a shared string: the child itself, or the one in its run. */
  private Xml textOf(Xml k) {
    return k.tag.equals(p + "t") ? k : Xml.find(k, p + "t");
  }

  private boolean convertString(Xml si, String font) {
    List<Xml> group = new ArrayList<>();
    boolean any = false;
    for (Xml k : si.children(p + "t", p + "r")) {
      Xml t = textOf(k);
      if (t == null) continue;
      Xml own = k == t ? null : Xml.find(k, p + "rPr", p + "rFont");
      String name = own == null ? font : own.get("val");
      String plain = t.text();
      if (isBijoy(name) && !plain.isEmpty() && !hasBangla(plain)) {
        fonts.add(name);
        group.add(t);
        any = true;
      } else if (!plain.isEmpty()) {
        flush(group, true);
      }
      if (own != null && isBijoy(name)) {
        own.set("val", options.font);
        any = true;
      }
    }
    flush(group, true);
    return any;
  }

  private String plainText(Xml si) {
    StringBuilder out = new StringBuilder();
    for (Xml k : si.children(p + "t", p + "r")) {
      Xml t = textOf(k);
      if (t != null) out.append(t.text());
    }
    return out.toString();
  }

  private static <T> T pick(List<T> items, int i) {
    return i < items.size() ? items.get(i) : null;
  }

  private String excel() {
    Xml styles = xml("xl/styles.xml");
    p = styles == null ? null : styles.prefixFor(S);
    if (p == null) throw new IllegalArgumentException("This Excel file cannot be read");
    List<String> names = new ArrayList<>();
    Xml el = Xml.find(styles, p + "styleSheet", p + "fonts");
    if (el != null) {
      for (Xml f : el.children(p + "font")) names.add(Xml.attr(Xml.find(f, p + "name"), "val"));
    }
    List<String> cellFonts = new ArrayList<>();
    el = Xml.find(styles, p + "styleSheet", p + "cellXfs");
    if (el != null) {
      for (Xml x : el.children(p + "xf")) cellFonts.add(pick(names, number(x.get("fontId"))));
    }
    List<String> sheets = names("xl/worksheets/[^/]+\\.xml");
    List<Xml> items = new ArrayList<>();
    Map<Integer, Integer> moved = sharedStrings(sheets, cellFonts, items);

    List<String> text = new ArrayList<>();
    Map<String, String> columns = new LinkedHashMap<>();
    for (String name : sheets) {
      Map<String, String> byRef = sheet(name, cellFonts, items, moved, text);
      tableColumns(name, byRef, columns);
    }
    Integer quoted = notes.remove("formula-text");
    if (quoted != null && !fonts.isEmpty()) notes.put("formula-text", quoted);
    if (!columns.isEmpty()) {
      for (String name : sheets) {
        for (Xml f : xml(name).all(p + "f")) {
          String old = f.text();
          String made = old;
          for (Map.Entry<String, String> c : columns.entrySet()) {
            made = made.replace(c.getKey(), c.getValue());
          }
          if (!made.equals(old)) {
            f.setText(made, false);
            changed.add(name);
          }
        }
      }
    }

    for (String name : names("xl/comments/?[^/]*\\.xml")) {
      for (Xml t : xml(name).all(p + "text")) if (convertString(t, null)) changed.add(name);
    }
    for (String name : names("xl/(drawings|charts)/[^/]+\\.xml")) {
      String out = drawing(xml(name), null);
      if (out == null) continue;
      changed.add(name);
      text.add(out);
    }
    for (Xml n : styles.all(p + "name")) {
      if (isBijoy(n.get("val"))) {
        n.set("val", options.font);
        changed.add("xl/styles.xml");
      }
    }
    return String.join("\n", text);
  }

  /**
   * One shared string can be used by a Bijoy cell and by an English one. Those need two versions.
   *
   * @return the new number of each string that got a second version
   */
  private Map<Integer, Integer> sharedStrings(
      List<String> sheets, List<String> cellFonts, List<Xml> items) {
    Map<Integer, Integer> moved = new HashMap<>();
    String shared = "xl/sharedStrings.xml";
    Xml sst = Xml.find(xml(shared), p + "sst");
    if (sst == null) return moved;
    items.addAll(sst.children(p + "si"));
    Map<Integer, String> bijoyUse = new HashMap<>();
    Set<Integer> otherUse = new HashSet<>();
    for (String name : sheets) {
      for (Xml c : xml(name).all(p + "c")) {
        Xml v = Xml.find(c, p + "v");
        if (!"s".equals(c.get("t")) || v == null) continue;
        String font = pick(cellFonts, number(c.get("s")));
        if (isBijoy(font)) bijoyUse.put(number(v.text()), font);
        else otherUse.add(number(v.text()));
      }
    }
    int count = items.size();
    for (int i = 0; i < count; i++) {
      Xml si = items.get(i);
      String font = bijoyUse.get(i);
      boolean other = font == null || otherUse.contains(i);
      if (font != null && other) {
        Xml copy = si.copyTo(sst);
        if (convertString(copy, font)) {
          sst.kids.add(copy);
          moved.put(i, items.size());
          items.add(copy);
          changed.add(shared);
        }
      }
      if (convertString(si, other ? null : font)) changed.add(shared);
    }
    if (!moved.isEmpty() && sst.attrs.containsKey("uniqueCount")) {
      sst.set("uniqueCount", String.valueOf(items.size()));
    }
    return moved;
  }

  /** Converts the cells of one sheet. Returns the text of its Bijoy cells by their place. */
  private Map<String, String> sheet(
      String name, List<String> cellFonts, List<Xml> items, Map<Integer, Integer> moved,
      List<String> text) {
    Map<String, String> byRef = new HashMap<>();
    Xml row = null;
    List<String> line = new ArrayList<>();
    for (Xml c : xml(name).all(p + "c")) {
      if (c.parent != row) {
        if (row != null) text.add(String.join("\t", line));
        row = c.parent;
        line.clear();
      }
      String font = pick(cellFonts, number(c.get("s")));
      boolean bijoy = isBijoy(font);
      String kind = c.get("t", "n");
      Xml v = Xml.find(c, p + "v");
      String shown = v == null ? "" : v.text();
      if (kind.equals("s") && v != null) {
        int i = number(shown);
        if (bijoy && moved.containsKey(i)) {
          i = moved.get(i);
          v.kids.clear();
          v.kids.add(String.valueOf(i));
          changed.add(name);
        }
        Xml item = pick(items, i);
        shown = item == null ? "" : plainText(item);
        if (bijoy) byRef.put(c.get("r", ""), shown);
      } else if (kind.equals("inlineStr")) {
        Xml inline = Xml.find(c, p + "is");
        if (inline != null && convertString(inline, font)) changed.add(name);
        shown = inline == null ? "" : plainText(inline);
        if (bijoy) byRef.put(c.get("r", ""), shown);
      } else if (kind.equals("str") && v != null && bijoy && !hasBangla(shown)) {
        shown = one(shown); // the last result of a formula
        v.setText(shown, false);
        changed.add(name);
      } else if (kind.equals("n") && v != null && bijoy) {
        fonts.add(font);
        note("numbers");
      }
      Xml f = Xml.find(c, p + "f");
      if (f != null && QUOTED.matcher(f.text()).find()) note("formula-text");
      line.add(shown);
    }
    if (row != null) text.add(String.join("\t", line));

    String[] tags = {"oddHeader", "evenHeader", "firstHeader", "oddFooter", "evenFooter", "firstFooter"};
    for (int i = 0; i < tags.length; i++) tags[i] = p + tags[i];
    for (Xml hf : xml(name).all(tags)) {
      String old = hf.text();
      String made = headerFooter(old);
      if (!made.equals(old)) {
        hf.setText(made, false);
        changed.add(name);
      }
    }
    return byRef;
  }

  /** Excel refuses a table whose column names differ from its header cells. */
  private void tableColumns(String sheet, Map<String, String> byRef, Map<String, String> columns) {
    Xml rels = xml(sheet.replaceAll("([^/]+)$", "_rels/$1.rels"));
    if (rels == null) return;
    for (Xml rel : rels.all("Relationship")) {
      if (!rel.get("Type", "").endsWith("/table")) continue;
      String path = rel.get("Target", "").replaceAll("^\\.\\./", "xl/").replaceAll("^/", "");
      Xml table = Xml.find(xml(path), p + "table");
      if (table == null || "0".equals(table.get("headerRowCount"))) continue;
      Matcher at = Pattern.compile("([A-Z]{1,3})([0-9]+)").matcher(table.get("ref", ""));
      Xml cols = Xml.find(table, p + "tableColumns");
      if (!at.lookingAt() || cols == null) continue;
      int column = columnNumber(at.group(1));
      for (Xml col : cols.children(p + "tableColumn")) {
        String now = byRef.get(columnName(column++) + at.group(2));
        String old = col.get("name");
        if (now == null || old == null || now.equals(old)) continue;
        col.set("name", now);
        columns.put("[" + old + "]", "[" + now + "]");
        changed.add(path);
      }
    }
  }

  /** &amp;"SutonnyMJ,Regular"Avwg sets the font for the text after it, up to the next section. */
  private String headerFooter(String code) {
    String[] font = {null};
    return Data.swap(
        HEADER_CODE,
        code,
        m -> {
          String all = m.group();
          if (m.group(1) != null) {
            font[0] = m.group(1);
            if (!isBijoy(font[0])) return all;
            fonts.add(font[0]);
            return "&\"" + options.font + m.group(2) + "\"";
          }
          if (all.equals("&L") || all.equals("&C") || all.equals("&R")) font[0] = null;
          return all.startsWith("&") || !isBijoy(font[0]) || hasBangla(all) ? all : one(all);
        });
  }

  private static int columnNumber(String name) {
    int n = 0;
    for (char c : name.toCharArray()) n = n * 26 + c - 'A' + 1;
    return n;
  }

  private static String columnName(int n) {
    StringBuilder out = new StringBuilder();
    for (; n > 0; n = (n - 1) / 26) out.insert(0, (char) ('A' + (n - 1) % 26));
    return out.toString();
  }
}
