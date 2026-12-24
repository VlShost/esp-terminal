// A physical read chunk is not a terminal line. Keep wire evidence and text
// presentation separately so changing the presentation cannot alter the export.
export type Direction = 'RX' | 'TX' | 'INFO';
export type Entry = { id: number; at: string; direction: Direction; text: string; hex?: string; partial?: boolean };
const MAX_LINE = 65536;
export class Transcript {
  private lines: Entry[] = [];
  private chunks: Entry[] = [];
  private decoder = new TextDecoder();
  private current: Entry | null = null;
  private lastCR = false;
  private id = 0;
  private limit: number;
  constructor(limit = 4000) { this.limit = limit; }
  private entry(direction: Direction, at: string, text: string, hex?: string): Entry {
    return { id: ++this.id, direction, at, text, ...(hex === undefined ? {} : { hex }) };
  }
  private retain(target: Entry[], entry: Entry) {
    target.push(entry);
    if (target.length > this.limit) target.splice(0, target.length - this.limit);
  }
  private openLine(at: string) {
    if (!this.current || !this.lines.includes(this.current)) {
      this.current = { ...this.entry('RX', at, ''), partial: true };
      this.retain(this.lines, this.current);
    }
    return this.current;
  }
  private appendText(text: string, at: string) {
    for (const char of text) {
      if (char === '\n' && this.lastCR) { this.lastCR = false; continue; }
      this.lastCR = char === '\r';
      if (char === '\r' || char === '\n') {
        if (this.current) this.current.partial = false;
        else this.retain(this.lines, this.entry('RX', at, ''));
        this.current = null;
      } else {
        const line = this.openLine(at);
        line.text += char;
        // Bound pathological streams with no line endings without discarding bytes.
        if (line.text.length >= MAX_LINE) this.current = null;
      }
    }
  }
  receive(bytes: Uint8Array, at: string) {
    const text = this.decoder.decode(bytes, { stream: true });
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join(' ');
    this.retain(this.chunks, this.entry('RX', at, text, hex));
    this.appendText(text, at);
  }
  append(direction: 'TX' | 'INFO', at: string, text: string, hex?: string) {
    this.retain(this.chunks, this.entry(direction, at, text, hex));
    this.retain(this.lines, this.entry(direction, at, text, hex));
  }
  endSession(at: string) {
    this.appendText(this.decoder.decode(), at);
    this.current = null;
    this.lastCR = false;
    this.decoder = new TextDecoder();
  }
  clear() {
    this.lines = [];
    this.chunks = [];
    this.current = null;
    this.lastCR = false;
    this.decoder = new TextDecoder();
  }
  snapshot() {
    return { lines: this.lines.map(entry => ({ ...entry })), chunks: this.chunks.map(entry => ({ ...entry })) };
  }
}
