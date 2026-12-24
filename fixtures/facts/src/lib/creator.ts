abstract class Root {
  load() {
    return [this.first(), this.second()];
  }
  protected abstract first(): string;
  protected abstract second(): string;
}

export abstract class Creator<T> extends Root {
  #shared = '';

  static build() {
    return [this.left(), this.right()];
  }
  static left() {
    return '';
  }
  static right() {
    return '';
  }

  create(): string[] {
    this.#shared = this.globals();
    return [this.#shared, ...this.finish()];
  }
  protected finish() {
    return [this.locals(), this.#rest()];
  }
  #rest() {
    return this.rest();
  }
  replaced() {
    return [this.alone(), this.globals()];
  }
  nested() {
    return [
      this.apart(),
      function (this: Creator<string>) {
        return this.globals();
      },
    ];
  }

  protected abstract globals(): string;
  protected abstract locals(): string;
  protected abstract rest(): string;
  protected abstract alone(): string;
  protected abstract apart(): string;
}
