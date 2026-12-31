// SHOWCASE BUILD: hosts such as Vercel run several copies of the app, and each builds its own
// in-memory database. Sample records get predictable ids ("user-1", "booking-3"…) instead of random
// ones, so a sign-in or a link made on one copy means the same record on every other copy.
// Only the start-up data is numbered; records added while the app runs keep random ids.
import { Prisma, type PrismaClient } from "@prisma/client";

type Data = Record<string, unknown>;

const models = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m.fields]));
const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []) as Data[];

export function withFixedIds(db: PrismaClient): PrismaClient {
  const counts = new Map<string, number>();

  /** Numbers one new record, and any records created along with it. */
  const number = (model: string, data: Data) => {
    for (const f of models.get(model) ?? []) {
      if (f.isId && f.type === "String" && f.hasDefaultValue) {
        const n = (counts.get(model) ?? 0) + 1;
        counts.set(model, n);
        data.id ??= `${model[0].toLowerCase()}${model.slice(1)}-${n}`;
      }
      const nested = f.kind === "object" ? (data[f.name] as Data | undefined) : undefined;
      if (!nested) continue;
      for (const d of list(nested.create)) number(f.type, d);
      for (const d of list((nested.createMany as Data | undefined)?.data)) number(f.type, d);
      for (const d of list(nested.connectOrCreate)) number(f.type, d.create as Data);
    }
  };

  return db.$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          const a = args as { data?: unknown; create?: Data };
          if (operation === "create" || operation === "createMany") for (const d of list(a.data)) number(model, d);
          if (operation === "upsert" && a.create) number(model, a.create);
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;
}
