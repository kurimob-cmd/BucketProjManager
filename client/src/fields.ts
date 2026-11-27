// Local replacement for the SDK's actionFields macro.
//
// The views spread `FIELDS.<action>.<field>` onto <input> and
// <textarea> elements (alongside their own aria-label, className,
// value and onChange) so the DOM field carries the request field's
// name. That is all the information the markup needs, so each leaf is
// simply `{ name: "<field>" }`, produced lazily by nested proxies.

import type { z } from "zod";

export interface FieldProps {
  name: string;
}

export type ActionFields<A> = {
  [K in keyof A]: A[K] extends { request: infer R }
    ? R extends z.ZodType<infer O>
      ? { [F in keyof O & string]: FieldProps }
      : never
    : never;
};

export function actionFields<A>(): ActionFields<A> {
  const perAction = new Proxy(
    {},
    {
      get(_target, actionName) {
        if (typeof actionName !== "string") return undefined;
        return new Proxy(
          {},
          {
            get(_innerTarget, fieldName) {
              if (typeof fieldName !== "string") return undefined;
              return { name: fieldName } satisfies FieldProps;
            },
          },
        );
      },
    },
  );
  return perAction as ActionFields<A>;
}
