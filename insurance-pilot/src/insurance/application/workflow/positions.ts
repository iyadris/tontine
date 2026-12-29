import { fail } from "../../domain/errors";
import type { Position } from "../../domain/model";
import { DEFAULT_POSITIONS } from "../../domain/positions";
import { holdsOn } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { AssignmentView, PositionApi } from "../api";
import type { Repositories } from "../spi";
import { mustGet, nowIso, today, type WorkflowContext } from "./context";
import { assignPosition } from "./members";

async function assertLabelFree(r: Repositories, label: string, selfId?: string) {
  const other = await r.positions.findByLabel(label);
  if (other && other.id !== selfId) fail("POSITION_LABEL_TAKEN", { label });
}

export function positionWorkflow(ctx: WorkflowContext): PositionApi {
  return {
    list: () =>
      ctx.uow.read(async (r) => {
        const [positions, assignments, members] = await Promise.all([r.positions.list(), r.assignments.list(), r.members.list()]);
        const name = new Map(members.map((m) => [m.id, m.name]));
        const day = today(ctx);
        return positions
          .map((p) => {
            const history: AssignmentView[] = assignments
              .filter((a) => a.positionId === p.id)
              .map((a) => ({ ...a, memberName: name.get(a.memberId) ?? "?", current: holdsOn(a, day) }))
              .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.memberName.localeCompare(b.memberName));
            return { ...p, holders: history.filter((a) => a.current), history };
          })
          .sort((a, b) => Number(b.canValidate) - Number(a.canValidate) || a.label.localeCompare(b.label));
      }),

    // R24
    create: ({ label, canValidate }) =>
      ctx.uow.write(async (r) => {
        const clean = InsuranceValidator.required(label, "label");
        await assertLabelFree(r, clean);
        const position: Position = { id: ctx.ids.next(), label: clean, canValidate, createdAt: nowIso(ctx) };
        await r.positions.save(position);
        return position;
      }),

    // R81 : seulement si aucun poste n'existe ; ceux de l'association ne sont jamais touchés.
    // Lecture d'abord : un démarrage ordinaire ne prend pas le verrou d'écriture.
    installDefaults: async () => {
      if ((await ctx.uow.read((r) => r.positions.list())).length > 0) return;
      await ctx.uow.write(async (r) => {
        if ((await r.positions.list()).length > 0) return;
        for (const p of DEFAULT_POSITIONS) await r.positions.save({ id: ctx.ids.next(), ...p, createdAt: nowIso(ctx) });
      });
    },

    update: (id, { label, canValidate }) =>
      ctx.uow.write(async (r) => {
        const position = await mustGet(r.positions.get(id), "position", id);
        const clean = InsuranceValidator.required(label, "label");
        await assertLabelFree(r, clean, id);
        const updated = { ...position, label: clean, canValidate };
        await r.positions.save(updated);
        return updated;
      }),

    // R25
    assign: (input) => ctx.uow.write((r) => assignPosition(ctx, r, input)),

    end: (assignmentId, endDate) =>
      ctx.uow.write(async (r) => {
        const assignment = await mustGet(r.assignments.get(assignmentId), "assignment", assignmentId);
        if (assignment.endDate !== null) fail("ASSIGNMENT_ENDED");
        InsuranceValidator.period(assignment.startDate, endDate);
        const updated = { ...assignment, endDate };
        await r.assignments.save(updated);
        return updated;
      }),
  };
}
