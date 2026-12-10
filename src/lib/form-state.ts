/** Result of a form action, shown inline by <ActionForm>. Shared by server actions and the client. */
export type FormState = { ok: boolean; error: string | null; /** where to go after success */ go?: string; /** bumps on every submit */ n: number };
export const initialFormState: FormState = { ok: false, error: null, n: 0 };
