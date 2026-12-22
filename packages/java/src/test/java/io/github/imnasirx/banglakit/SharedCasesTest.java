package io.github.imnasirx.banglakit;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;

/** The cases every language must pass. They are made by spec/spec.test.ts. */
class SharedCasesTest {
  private static final Path SPEC = Paths.get(System.getProperty("spec", "../../spec"));

  private static Object json(String name) throws IOException {
    byte[] bytes = Files.readAllBytes(SPEC.resolve("cases/" + name + ".json"));
    return new Data.Json(new String(bytes, StandardCharsets.UTF_8)).read();
  }

  /** Runs one function over its cases. It gets the text arguments and the options. */
  private static void run(String name, BiFunction<String[], Map<String, Object>, Object> fn)
      throws IOException {
    List<Map<String, Object>> cases = Data.list(json(name));
    assertFalse(cases.isEmpty());
    for (Map<String, Object> c : cases) {
      List<String> args = new ArrayList<>();
      Map<String, Object> options = Collections.emptyMap();
      for (Object a : Data.list(c.get("args"))) {
        if (a instanceof Map) options = Data.map(a);
        else args.add(a.toString());
      }
      String what = name + " " + c.get("args");
      Map<String, Object> o = options;
      if (c.containsKey("error")) {
        assertThrows(
            IllegalArgumentException.class, () -> fn.apply(args.toArray(new String[0]), o), what);
      } else {
        assertEquals(plain(c.get("want")), plain(fn.apply(args.toArray(new String[0]), o)), what);
      }
    }
  }

  /** A result in the shape of the shared cases: maps, lists, text and numbers. */
  private static Object plain(Object x) {
    if (x instanceof Integer) return BigDecimal.valueOf((Integer) x);
    if (x instanceof List) {
      List<Object> out = new ArrayList<>();
      for (Object v : (List<?>) x) out.add(plain(v));
      return out;
    }
    if (x == null || x instanceof String || x instanceof Boolean || x instanceof BigDecimal) return x;
    Map<String, Object> out = new LinkedHashMap<>();
    if (x instanceof Map) {
      for (Map.Entry<?, ?> e : ((Map<?, ?>) x).entrySet()) {
        out.put((String) e.getKey(), plain(e.getValue()));
      }
      return out;
    }
    try {
      for (java.lang.reflect.Field f : x.getClass().getFields()) {
        if (f.get(x) != null) out.put(f.getName(), plain(f.get(x)));
      }
    } catch (IllegalAccessException e) {
      throw new AssertionError(e);
    }
    return out;
  }

  private static int number(Object x, int other) {
    return x == null ? other : ((BigDecimal) x).intValueExact();
  }

  private static Numbers.Options words(Map<String, Object> o) {
    Numbers.Options out = new Numbers.Options().only(!Boolean.FALSE.equals(o.get("only")));
    if ("colloquial".equals(o.get("hundred"))) out.colloquialHundred();
    if (o.containsKey("lakh")) out.lakh((String) o.get("lakh"));
    if (o.containsKey("negativeWord")) out.negativeWord((String) o.get("negativeWord"));
    if (o.containsKey("pointWord")) out.pointWord((String) o.get("pointWord"));
    return out;
  }

  private static Sms.Options sms(Map<String, Object> o) {
    Sms.Options out = new Sms.Options();
    if (o.containsKey("encoding")) out.encoding((String) o.get("encoding"));
    Object price = o.get("costPerSegment");
    if (price instanceof String) out.costPerSegment((String) price);
    if (price instanceof Map) Data.<String>map(price).forEach(out::costPerSegment);
    if (o.containsKey("recipients")) out.recipients(number(o.get("recipients"), 1));
    if (Boolean.TRUE.equals(o.get("parts"))) out.withParts();
    if (o.containsKey("limits")) {
      Data.<Map<String, Object>>map(o.get("limits"))
          .forEach((k, v) -> out.limits(k, number(v.get("single"), 0), number(v.get("multi"), 0)));
    }
    return out;
  }

  @Test
  void numbers() throws IOException {
    run("toBanglaDigits", (a, o) -> Numbers.toBanglaDigits(a[0]));
    run("toEnglishDigits", (a, o) -> Numbers.toEnglishDigits(a[0]));
    run("toWords", (a, o) -> Numbers.toWords(a[0], words(o)));
    run("toTaka", (a, o) -> Numbers.toTaka(a[0], words(o)));
    run(
        "formatLakh",
        (a, o) -> {
          String out =
              o.containsKey("fractionDigits")
                  ? Numbers.formatLakh(a[0], number(o.get("fractionDigits"), 0))
                  : Numbers.formatLakh(a[0]);
          return "bn".equals(o.get("digits")) ? Numbers.toBanglaDigits(out) : out;
        });
  }

  @Test
  void ids() throws IOException {
    run("parsePhone", (a, o) -> Ids.parsePhone(a[0]));
    run("parseNid", (a, o) -> Ids.parseNid(a[0]));
    assertTrue(Ids.isValidPhone("০১৭১২-৩৪৫৬৭৮"));
    assertFalse(Ids.isValidPhone("0121234567"));
    assertTrue(Ids.isValidNid("1234567890"));
    assertFalse(Ids.isValidNid("12"));
  }

  @Test
  void sms() throws IOException {
    run("smsInfo", (a, o) -> Sms.info(a[0], sms(o)));
    run("optimizeSms", (a, o) -> Sms.optimize(a[0], sms(o)));
  }

  @Test
  void names() throws IOException {
    run(
        "matchNames",
        (a, o) -> Names.match(a[0], a[1], number(o.get("match"), 88), number(o.get("review"), 70)));
    run("nameKeys", (a, o) -> Names.keys(a[0]));
  }

  @Test
  void bijoy() throws IOException {
    run("bijoyToUnicode", (a, o) -> Bijoy.toUnicode(a[0], Boolean.TRUE.equals(o.get("strict"))));
    run(
        "unicodeToBijoy",
        (a, o) -> {
          String latin = (String) o.getOrDefault("latin", "keep");
          if (latin.equals("zz")) throw new IllegalArgumentException("Java has a boolean for this");
          return Bijoy.fromUnicode(a[0], Boolean.TRUE.equals(o.get("strict")), latin.equals("keep"));
        });
    run("isBijoyFont", (a, o) -> Office.isBijoyFont(a[0]));
  }

  private static Map<String, byte[]> unzip(byte[] file) throws IOException {
    Map<String, byte[]> out = new LinkedHashMap<>();
    try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(file))) {
      byte[] buffer = new byte[8192];
      for (ZipEntry e = in.getNextEntry(); e != null; e = in.getNextEntry()) {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        for (int n = in.read(buffer); n >= 0; n = in.read(buffer)) data.write(buffer, 0, n);
        out.put(e.getName(), data.toByteArray());
      }
    }
    return out;
  }

  private static void office(byte[] file, Map<String, Object> o, Map<String, Object> want)
      throws IOException {
    Office.Options options = new Office.Options();
    if (o.containsKey("font")) options.font((String) o.get("font"));
    if (o.containsKey("bijoyFonts")) {
      for (String f : Data.<String>list(o.get("bijoyFonts"))) options.bijoyFont(f);
    }
    byte[] copy = file.clone();
    Office.Result got = Office.convert(file, options);
    assertArrayEquals(copy, file, "the input must not change");
    assertEquals(want.get("kind"), got.kind);
    assertEquals(plain(want.get("words")), plain(got.words));
    assertEquals(want.get("fonts"), got.fonts);
    assertEquals(want.get("text"), got.text);
    assertEquals(want.get("check"), got.check);
    Map<String, Object> notes = new LinkedHashMap<>();
    for (Map<String, Object> n : Data.<Map<String, Object>>list(want.get("notes"))) {
      notes.put((String) n.get("code"), n.get("count"));
    }
    assertEquals(notes, plain(got.notes));
    Map<String, byte[]> before = unzip(file);
    Map<String, byte[]> after = unzip(got.file);
    assertEquals(new ArrayList<>(before.keySet()), new ArrayList<>(after.keySet()));
    Map<String, String> changed = Data.map(want.get("changed"));
    for (String name : after.keySet()) {
      String old = new String(before.get(name), StandardCharsets.UTF_8);
      assertEquals(
          changed.getOrDefault(name, old),
          new String(after.get(name), StandardCharsets.UTF_8),
          name);
    }
  }

  @Test
  void officeFiles() throws IOException {
    Map<String, Object> cases = Data.map(json("office"));
    for (Map<String, Object> f : Data.<Map<String, Object>>list(cases.get("files"))) {
      byte[] file = Files.readAllBytes(SPEC.resolve("files/" + f.get("file")));
      office(file, Collections.emptyMap(), Data.map(f.get("want")));
    }
    for (Map<String, Object> made : Data.<Map<String, Object>>list(cases.get("packages"))) {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      try (ZipOutputStream zip = new ZipOutputStream(out)) {
        for (Map.Entry<String, String> e : Data.<String>map(made.get("parts")).entrySet()) {
          zip.putNextEntry(new ZipEntry(e.getKey()));
          zip.write(e.getValue().getBytes(StandardCharsets.UTF_8));
        }
      }
      office(out.toByteArray(), Data.map(made.get("opts")), Data.map(made.get("want")));
    }
  }

  @Test
  void refusesOtherFiles() throws IOException {
    byte[] good = Files.readAllBytes(SPEC.resolve("files/in.docx"));
    byte[] cut = java.util.Arrays.copyOf(good, good.length / 2);
    byte[][] files = {{}, {1, 2, 3}, {(byte) 0xd0, (byte) 0xcf, 0x11}, new byte[100], cut};
    for (byte[] file : files) {
      assertThrows(IllegalArgumentException.class, () -> Office.convert(file));
    }
    // Damage one byte in 300 places: every result is a file or a clear refusal, never a crash.
    for (int i = 0; i < good.length; i += good.length / 300) {
      byte[] bad = good.clone();
      bad[i] ^= 0x55;
      try {
        Office.convert(bad);
      } catch (IllegalArgumentException e) {
        assertFalse(e.getMessage().isEmpty());
      }
    }
    assertNull(Ids.parseNid("abc"));
  }
}
