import { buildTaskCreateAction, logTaskCreateAction } from "@/lib/kanban/task-create-action";

describe("task_create nel registro azioni", () => {
  it("scrive l'id in taskId (non task_id) e lo lascia in data.task", () => {
    const row = buildTaskCreateAction({ taskId: 42, userId: "u1", siteId: "s1" });
    expect(row).toEqual({
      type: "task_create",
      data: { task: 42 },
      user_id: "u1",
      taskId: 42,
      site_id: "s1",
    });
    expect(row).not.toHaveProperty("task_id");
    expect(buildTaskCreateAction({ taskId: 1, userId: "u1" })).not.toHaveProperty("site_id");
  });

  it("non lancia mai: errore restituito o eccezione danno false", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const ok = { from: () => ({ insert: async () => ({ error: null }) }) };
    const withError = { from: () => ({ insert: async () => ({ error: { message: "rls" } }) }) };
    const throwing = {
      from: () => ({
        insert: () => Promise.reject(new Error("rete")),
      }),
    };
    const throwingSync = {
      from: () => {
        throw new Error("client");
      },
    };
    await expect(logTaskCreateAction(ok, { taskId: 1, userId: "u" })).resolves.toBe(true);
    await expect(logTaskCreateAction(withError, { taskId: 1, userId: "u" })).resolves.toBe(false);
    await expect(logTaskCreateAction(throwing, { taskId: 1, userId: "u" })).resolves.toBe(false);
    await expect(logTaskCreateAction(throwingSync as never, { taskId: 1, userId: "u" })).resolves.toBe(false);
    spy.mockRestore();
  });

  it("passa a insert la riga costruita", async () => {
    const insert = jest.fn(async () => ({ error: null }));
    await logTaskCreateAction({ from: () => ({ insert }) }, { taskId: 7, userId: "u", siteId: "s" });
    expect(insert).toHaveBeenCalledWith(buildTaskCreateAction({ taskId: 7, userId: "u", siteId: "s" }));
  });
});
