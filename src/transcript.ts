// A physical read chunk is not a terminal line. Keep wire evidence and text
// presentation separately so changing the presentation cannot alter the export.
export type Direction = 'RX' | 'TX' | 'INFO';
export type Entry = { id: number; at: string; direction: Direction; text: string; hex?: string; partial?: boolean; echo?: boolean; txState?: 'pending' | 'sent' | 'failed' };
const MAX_LINE = 65536;
export class Transcript {
  private lines: Entry[] = [];
  private chunks: Entry[] = [];
  private decoder = new TextDecoder();
  private current: Entry | null = null;
  private lastCR = false;
  private id = 0;
  private limit: number;
  private recent: { commands: Set<string>; at: number; txId: number }[] = [];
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
  private classifyEcho(line: Entry, at: string) {
    const time = Date.parse(at);
    this.recent = this.recent.filter(x => time - x.at <= 2000 && time >= x.at);
    const text = line.text.trim();
    // Only native block commands, exact complete lines, or an unfinished
    // matching prefix. The detailed and raw views never filter these rows.
    line.echo = !!text && this.recent.some(x => [...x.commands].some(command =>
      line.partial ? command.startsWith(text) : command === text));
  }
  private appendText(text: string, at: string) {
    for (const char of text) {
      if (char === '\n' && this.lastCR) { this.lastCR = false; continue; }
      this.lastCR = char === '\r';
      if (char === '\r' || char === '\n') {
        if (this.current) { this.current.partial = false; this.classifyEcho(this.current, at); }
        else this.retain(this.lines, this.entry('RX', at, ''));
        this.current = null;
      } else {
        const line = this.openLine(at);
        line.text += char;
        // Bound pathological streams with no line endings without discarding bytes.
        if (line.text.length >= MAX_LINE) this.current = null;
      }
    }
    if(this.current) this.classifyEcho(this.current, at);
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
  startTx(at: string, text: string, hex: string, detectEcho: boolean) {
    const entry = {...this.entry('TX', at, text, hex), txState:'pending' as const};
    this.retain(this.chunks, entry);
    this.retain(this.lines, entry);
    if(detectEcho) {
      const time=Date.parse(at);
      this.recent=this.recent.filter(x=>time-x.at<=2000&&time>=x.at);
      this.recent.push({commands:new Set(text.split(/\r\n|\r|\n/).map(x=>x.trim()).filter(Boolean)),at:time,txId:entry.id});
    }
    return entry.id;
  }
  finishTx(id: number, success: boolean) {
    for(const entry of [...this.chunks,...this.lines])if(entry.id===id)entry.txState=success?'sent':'failed';
    if(!success){this.recent=this.recent.filter(x=>x.txId!==id);for(const line of this.lines)if(line.direction==='RX'&&line.echo)line.echo=false;}
  }
  endSession(at: string) {
    this.appendText(this.decoder.decode(), at);
    this.current = null;
    this.lastCR = false;
    this.decoder = new TextDecoder();
    this.recent = [];
  }
  clear() {
    this.lines = [];
    this.chunks = [];
    this.current = null;
    this.lastCR = false;
    this.decoder = new TextDecoder();
    this.recent = [];
  }
  snapshot() {
    return { lines: this.lines.map(entry => ({ ...entry })), chunks: this.chunks.map(entry => ({ ...entry })) };
  }
}

export function cleanLines(entries: Entry[], hideEcho = true): Entry[] {
  return entries.filter(e=>e.direction==='RX'&&e.text.trim()!==''&&(!hideEcho||!e.echo));
}
