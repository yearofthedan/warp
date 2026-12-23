import type { ConfigData, DirModuleData, ModuleRefData, RefData, RequiredRefData } from '../config/data.ts';
import { declarationOf, type ModuleView, type View } from './resolve.ts';

const bindingOf = (config: ConfigData, holder: ModuleView, name: string, view: View): RefData | undefined => {
  const declared = declarationOf(config, holder.instance) as DirModuleData | undefined;
  return (view === 'test' ? declared?.testInputs?.[name] : undefined) ?? declared?.inputs?.[name];
};

export interface Concrete {
  holder: ModuleView;
  ref: RefData;
  via: RefData[];
}

const namedFrom = (holder: ModuleView, { up = 0 }: ModuleRefData | RequiredRefData): ModuleView | undefined => {
  let at: ModuleView | undefined = holder;
  for (let left = up; left > 0 && at; left -= 1) at = at.parent;
  return at;
};

export const concrete = (config: ConfigData, holder: ModuleView, ref: RefData, view: View): Concrete | undefined => {
  if (ref.kind === 'module') {
    const at = namedFrom(holder, ref);
    return at && { holder: at, ref: { ...ref, up: 0 }, via: [] };
  }
  if (ref.kind === 'package') return { holder, ref, via: [] };
  const { instance } = namedFrom(holder, ref)!;
  const bound = bindingOf(config, instance, ref.name, view);
  if (!bound || !instance.parent) return undefined;
  const surface = ref.surface ?? (bound.kind === 'package' ? undefined : bound.surface);
  const found = concrete(config, instance.parent, bound.kind === 'package' ? bound : { ...bound, surface }, view);
  return found && { ...found, via: [bound, ...found.via] };
};

const groupBindingOf = (config: ConfigData, holder: ModuleView, name: string, view: View): RefData[] | undefined => {
  const declared = declarationOf(config, holder.instance) as DirModuleData | undefined;
  return (view === 'test' ? declared?.testGroupInputs?.[name] : undefined) ?? declared?.groupInputs?.[name];
};

export const concreteAll = (config: ConfigData, holder: ModuleView, ref: RefData, view: View): Concrete[] => {
  if (ref.kind !== 'required') return [concrete(config, holder, ref, view) ?? []].flat();
  const { instance } = namedFrom(holder, ref)!;
  const group = groupBindingOf(config, instance, ref.name, view);
  const outside = instance.parent;
  if (!group || !outside) {
    const bound = bindingOf(config, instance, ref.name, view);
    if (bound?.kind !== 'required' || !outside) return [concrete(config, holder, ref, view) ?? []].flat();
    const surface = ref.surface ?? bound.surface;
    const next: RefData = surface === undefined ? bound : { ...bound, surface };
    return concreteAll(config, outside, next, view).map((found) => ({ ...found, via: [bound, ...found.via] }));
  }
  return group.flatMap((member) =>
    concreteAll(config, outside, member, view).map((found) => ({ ...found, via: [member, ...found.via] })),
  );
};

export const modulesNamed = (config: ConfigData, holder: ModuleView, ref: RefData): ModuleView[] => {
  const found = concrete(config, holder, ref, 'production');
  if (!found || found.ref.kind !== 'module') return [];
  const { module } = found.ref;
  return found.holder.children.filter((child) => child.name === module);
};
