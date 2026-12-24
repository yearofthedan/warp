import defaulted, { Get, Post as Send } from '@web/server';
import * as web from '@web/server/routes';
import { Ours, Theirs } from './decorators.ts';
import * as own from './decorators.ts';

const Local = (method: unknown, _context: unknown) => method;
const chosen = { Get: Local };

export class Pages {
  @Get('/') list() {}
  @Send() add() {}
  @web.Put() replace() {}
  @defaulted() reset() {}
  @Ours @Theirs() both() {}
  @own.Ours field = () => 0;
  @Local near() {}
  @chosen.Get picked() {}
  @web.nested.Get() deep() {}
  @((method: unknown) => method) inline() {}
  @Missing() unknown() {}
  plain() {}
}
