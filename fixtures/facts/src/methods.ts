interface Shelf {
  put(book: string): void;
}

abstract class Room {
  abstract open(): void;
  close() {}
}

export class Library extends Room implements Shelf, Iterable<string> {
  size = 0;
  put(book: string): void;
  put(book: string, copies: number): void;
  put(book: string) {
    this.shelve(book);
  }
  find = (book: string) => book;
  private shelve(book: string) {
    return book;
  }
  protected dust() {}
  #lock() {}
  open() {
    this.#lock();
  }
  static build() {
    return new Library();
  }
  get count() {
    return this.size;
  }
  [Symbol.iterator]() {
    return [''][Symbol.iterator]();
  }
}

export class Bell extends Map<string, string> {
  clear() {}
  ring() {}
}

abstract class Visitor<State> {
  visit(state: State) {
    this.enter(state);
  }
  enter(_state: State) {}
  static create() {}
}

export class Counter extends Visitor<number> {
  override enter() {}
  static override create() {}
  static visit() {}
}

export class List extends Array<string> {
  static isArray() {
    return true;
  }
}
