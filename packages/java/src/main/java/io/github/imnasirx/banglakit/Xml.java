package io.github.imnasirx.banglakit;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One element of a small XML tree for Office files. It keeps everything it does not understand
 * exactly as it was, and never fetches an entity. Attribute values and text stay escaped.
 */
final class Xml {
  private static final Pattern TAG =
      Pattern.compile(
          "<([^\\s/>!?]+)((?:\\s+[^\\s=/>]+\\s*=\\s*(?:\"[^\"]*+\"|'[^']*+'))*+)\\s*(/?)>");
  private static final Pattern ATTR =
      Pattern.compile("([^\\s=]+)\\s*=\\s*(?:\"([^\"]*+)\"|'([^']*+)')");
  private static final Pattern REF =
      Pattern.compile("&(?:#[xX]([0-9a-fA-F]+)|#([0-9]+)|([A-Za-z0-9_]+));");

  final String tag;
  final Xml parent;
  Map<String, String> attrs = new LinkedHashMap<>();
  /** Child elements, and raw text as String. */
  List<Object> kids = new ArrayList<>();

  Xml(String tag, Xml parent) {
    this.tag = tag;
    this.parent = parent;
  }

  static Xml parse(String xml) {
    Xml root = new Xml("", null);
    Xml at = root;
    if (xml.startsWith("\ufeff")) xml = xml.substring(1);
    Matcher m = TAG.matcher(xml);
    int i = 0;
    while (i < xml.length()) {
      int open = xml.indexOf('<', i);
      if (open < 0) open = xml.length();
      if (open > i) {
        at.kids.add(xml.substring(i, open));
        i = open;
        continue;
      }
      String mark = null;
      if (xml.startsWith("<!--", i)) mark = "-->";
      else if (xml.startsWith("<![CDATA[", i)) mark = "]]>";
      else if (xml.startsWith("<?", i)) mark = "?>";
      if (mark != null) {
        int end = xml.indexOf(mark, i);
        if (end < 0) throw damaged();
        end += mark.length();
        at.kids.add(xml.substring(i, end));
        i = end;
      } else if (xml.startsWith("</", i)) {
        int end = xml.indexOf('>', i);
        if (end < 0 || at.parent == null) throw damaged();
        if (!xml.substring(i + 2, end).trim().equals(at.tag)) throw damaged();
        at = at.parent;
        i = end + 1;
      } else {
        // A failed match also refuses <!DOCTYPE, which Office files never have.
        if (!m.region(i, xml.length()).lookingAt()) throw damaged();
        Xml el = new Xml(m.group(1), at);
        Matcher a = ATTR.matcher(m.group(2));
        while (a.find()) {
          String v = a.group(2) != null ? a.group(2) : a.group(3).replace("\"", "&quot;");
          el.attrs.put(a.group(1), v);
        }
        at.kids.add(el);
        if (m.group(3).isEmpty()) at = el;
        i = m.end();
      }
    }
    if (at != root) throw damaged();
    return root;
  }

  private static IllegalArgumentException damaged() {
    return new IllegalArgumentException("This file is damaged: its XML cannot be read");
  }

  String write() {
    StringBuilder out = new StringBuilder();
    write(out);
    return out.toString();
  }

  private void write(StringBuilder out) {
    for (Object k : kids) {
      if (k instanceof String) {
        out.append((String) k);
        continue;
      }
      Xml el = (Xml) k;
      out.append('<').append(el.tag);
      for (Map.Entry<String, String> a : el.attrs.entrySet()) {
        out.append(' ').append(a.getKey()).append("=\"").append(a.getValue()).append('"');
      }
      if (el.kids.isEmpty()) {
        out.append("/>");
      } else {
        out.append('>');
        el.write(out);
        out.append("</").append(el.tag).append('>');
      }
    }
  }

  static String escape(String s) {
    return s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;");
  }

  static String unescape(String s) {
    return s.indexOf('&') < 0 ? s : Data.swap(REF, s, Xml::reference);
  }

  private static String reference(Matcher m) {
    if (m.group(3) != null) {
      switch (m.group(3)) {
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "amp":
          return "&";
        case "quot":
          return "\"";
        case "apos":
          return "'";
        default:
          return m.group();
      }
    }
    try {
      int code = m.group(1) != null ? Integer.parseInt(m.group(1), 16) : Integer.parseInt(m.group(2));
      return new String(Character.toChars(code));
    } catch (IllegalArgumentException e) {
      return m.group(); // not a character
    }
  }

  String get(String name) {
    String v = attrs.get(name);
    return v == null ? null : unescape(v);
  }

  /** The attribute, or a default when it is not there. */
  String get(String name, String other) {
    String v = get(name);
    return v == null ? other : v;
  }

  void set(String name, String value) {
    if (value == null) attrs.remove(name);
    else attrs.put(name, escape(value));
  }

  String text() {
    StringBuilder out = new StringBuilder();
    for (Object k : kids) {
      if (k instanceof Xml) {
        out.append(((Xml) k).text());
        continue;
      }
      String s = (String) k;
      if (s.startsWith("<![CDATA[")) out.append(s, 9, s.length() - 3);
      else if (!s.startsWith("<")) out.append(unescape(s));
    }
    return out.toString();
  }

  void setText(String text, boolean preserve) {
    kids.clear();
    if (!text.isEmpty()) kids.add(escape(text));
    set("xml:space", preserve ? "preserve" : null);
  }

  /** The child elements with one of these tags, or all of them. */
  List<Xml> children(String... tags) {
    List<String> wanted = Arrays.asList(tags);
    List<Xml> out = new ArrayList<>();
    for (Object k : kids) {
      if (k instanceof Xml && (wanted.isEmpty() || wanted.contains(((Xml) k).tag))) out.add((Xml) k);
    }
    return out;
  }

  /** The first child along a path of tags. Works on null, so that lookups can be chained. */
  static Xml find(Xml el, String... path) {
    for (String tag : path) {
      if (el == null) return null;
      Xml hit = null;
      for (Object k : el.kids) {
        if (k instanceof Xml && ((Xml) k).tag.equals(tag)) {
          hit = (Xml) k;
          break;
        }
      }
      el = hit;
    }
    return el;
  }

  static String attr(Xml el, String name) {
    return el == null ? null : el.get(name);
  }

  /** Every element with one of these tags, in document order. */
  List<Xml> all(String... tags) {
    List<Xml> out = new ArrayList<>();
    collect(Arrays.asList(tags), out);
    return out;
  }

  private void collect(List<String> tags, List<Xml> out) {
    for (Object k : kids) {
      if (!(k instanceof Xml)) continue;
      Xml el = (Xml) k;
      if (tags.contains(el.tag)) out.add(el);
      el.collect(tags, out);
    }
  }

  Xml ancestor(String name) {
    Xml p = parent;
    while (p != null && !p.tag.equals(name)) p = p.parent;
    return p;
  }

  /** Put a child before the first child with one of these tags, or at the end. */
  void insertBefore(Xml el, List<String> tags) {
    int place = 0;
    while (place < kids.size()) {
      Object k = kids.get(place);
      if (k instanceof Xml && tags.contains(((Xml) k).tag)) break;
      place++;
    }
    kids.add(place, el);
  }

  Xml copyTo(Xml newParent) {
    Xml out = new Xml(tag, newParent);
    out.attrs.putAll(attrs);
    for (Object k : kids) out.kids.add(k instanceof Xml ? ((Xml) k).copyTo(out) : k);
    return out;
  }

  /** The prefix, with its colon, that the file uses for a namespace. "" for the default one. */
  String prefixFor(List<String> uris) {
    for (Xml el : children()) {
      for (Map.Entry<String, String> a : el.attrs.entrySet()) {
        if (!uris.contains(a.getValue())) continue;
        if (a.getKey().equals("xmlns")) return "";
        if (a.getKey().startsWith("xmlns:")) return a.getKey().substring(6) + ":";
      }
    }
    return null;
  }
}
