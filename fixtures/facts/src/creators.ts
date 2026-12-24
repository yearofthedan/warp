import { Creator } from './lib/creator.ts';

export class Guards extends Creator<string> {
  #shared = '';

  protected first() {
    return '';
  }
  protected second() {
    return '';
  }
  static left() {
    return '';
  }
  static right() {
    return '';
  }
  left() {
    return this.#shared;
  }
  protected globals() {
    return '';
  }
  protected locals() {
    return '';
  }
  protected rest() {
    return '';
  }
  protected alone() {
    return '';
  }
  protected apart() {
    return '';
  }
  replaced() {
    return [];
  }
}
