package io.github.imnasirx.banglakit;

import java.io.ByteArrayOutputStream;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.CRC32;
import java.util.zip.DataFormatException;
import java.util.zip.Deflater;
import java.util.zip.Inflater;

/**
 * Reads and writes the zip container of Office files in memory, so that a document is never written
 * to a temporary folder. Parts that do not change keep their packed bytes.
 */
final class Zip {
  /** Largest single part that will be unpacked. A tiny file can claim to hold gigabytes. */
  private static final int MAX_PART = 256 * 1024 * 1024;

  static final class Entry {
    final String name;
    private int flags;
    private int method;
    private int time;
    private int crc;
    private int size;
    private byte[] data;

    private Entry(String name) {
      this.name = name;
    }

    byte[] read() {
      if ((flags & 1) != 0) throw new IllegalArgumentException("This file is password protected");
      if (method == 0) return data;
      if (method != 8) {
        throw new IllegalArgumentException("This file uses a compression that is not supported");
      }
      Inflater inflater = new Inflater(true);
      try {
        // One more byte, which older versions of zlib need for raw data.
        inflater.setInput(Arrays.copyOf(data, data.length + 1));
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(64, data.length * 4));
        byte[] buffer = new byte[65536];
        while (!inflater.finished()) {
          int n = inflater.inflate(buffer);
          if (n == 0 && !inflater.finished()) throw damaged();
          out.write(buffer, 0, n);
          if (out.size() > MAX_PART) {
            throw new IllegalArgumentException("This file is too large to convert");
          }
        }
        return out.toByteArray();
      } catch (DataFormatException e) {
        throw damaged();
      } finally {
        inflater.end();
      }
    }

    void write(byte[] bytes) {
      CRC32 sum = new CRC32();
      sum.update(bytes);
      Deflater deflater = new Deflater(Deflater.DEFAULT_COMPRESSION, true);
      try {
        deflater.setInput(bytes);
        deflater.finish();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[65536];
        while (!deflater.finished()) out.write(buffer, 0, deflater.deflate(buffer));
        data = out.toByteArray();
      } finally {
        deflater.end();
      }
      flags = 0x800; // the name is UTF-8
      method = 8;
      crc = (int) sum.getValue();
      size = bytes.length;
    }

    private void header(ByteBuffer out, byte[] nameBytes) {
      out.putShort((short) 20);
      out.putShort((short) (flags & ~8)); // sizes are in the header, so no data descriptor
      out.putShort((short) method).putInt(time).putInt(crc).putInt(data.length).putInt(size);
      out.putShort((short) nameBytes.length);
    }
  }

  private Zip() {}

  static IllegalArgumentException damaged() {
    return new IllegalArgumentException("This is not an Office file, or it is damaged");
  }

  static List<Entry> read(byte[] file) {
    ByteBuffer b = ByteBuffer.wrap(file).order(ByteOrder.LITTLE_ENDIAN);
    int end = file.length - 22;
    int stop = Math.max(0, end - 65535);
    while (end >= stop && b.getInt(end) != 0x06054b50) end--;
    if (end < stop) throw damaged();
    int count = b.getShort(end + 10) & 0xffff;
    int p = b.getInt(end + 16);
    if (count == 0xffff || p == -1) {
      throw new IllegalArgumentException("This file is too large to convert");
    }
    List<Entry> out = new ArrayList<>();
    try {
      for (int i = 0; i < count; i++) {
        if (b.getInt(p) != 0x02014b50) throw damaged();
        int nameSize = b.getShort(p + 28) & 0xffff;
        Entry e = new Entry(new String(slice(b, p + 46, nameSize), StandardCharsets.UTF_8));
        e.flags = b.getShort(p + 8);
        e.method = b.getShort(p + 10);
        e.time = b.getInt(p + 12);
        e.crc = b.getInt(p + 16);
        e.size = b.getInt(p + 24);
        int local = b.getInt(p + 42);
        int start = local + 30 + (b.getShort(local + 26) & 0xffff) + (b.getShort(local + 28) & 0xffff);
        e.data = slice(b, start, b.getInt(p + 20));
        out.add(e);
        p += 46 + nameSize + (b.getShort(p + 30) & 0xffff) + (b.getShort(p + 32) & 0xffff);
      }
    } catch (IndexOutOfBoundsException | BufferUnderflowException e) {
      throw damaged();
    }
    return out;
  }

  private static byte[] slice(ByteBuffer b, int from, int size) {
    if (from < 0 || size < 0 || size > b.capacity() - from) throw damaged();
    return Arrays.copyOfRange(b.array(), from, from + size);
  }

  static byte[] write(List<Entry> entries) {
    long total = 22;
    for (Entry e : entries) {
      total += 76 + 2L * e.name.getBytes(StandardCharsets.UTF_8).length + e.data.length;
    }
    if (total > Integer.MAX_VALUE - 8) {
      throw new IllegalArgumentException("This file is too large to convert");
    }
    ByteBuffer out = ByteBuffer.allocate((int) total).order(ByteOrder.LITTLE_ENDIAN);
    int[] at = new int[entries.size()];
    for (int i = 0; i < at.length; i++) {
      Entry e = entries.get(i);
      byte[] name = e.name.getBytes(StandardCharsets.UTF_8);
      at[i] = out.position();
      out.putInt(0x04034b50);
      e.header(out, name);
      out.putShort((short) 0).put(name).put(e.data);
    }
    int dir = out.position();
    for (int i = 0; i < at.length; i++) {
      Entry e = entries.get(i);
      byte[] name = e.name.getBytes(StandardCharsets.UTF_8);
      out.putInt(0x02014b50).putShort((short) 20);
      e.header(out, name);
      out.putInt(0).putInt(0).putInt(0).putInt(at[i]).put(name);
    }
    int size = out.position() - dir;
    out.putInt(0x06054b50).putInt(0).putShort((short) at.length).putShort((short) at.length);
    out.putInt(size).putInt(dir).putShort((short) 0);
    return out.array();
  }
}
