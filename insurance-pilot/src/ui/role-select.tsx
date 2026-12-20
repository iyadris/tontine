import { MEMBER_ROLES, type MemberRole } from "@/insurance/domain/model";
import type { Dict } from "@/i18n";
import { Select } from "./index";

export function RoleSelect({ d, id, defaultValue = "MEMBER" }: { d: Dict; id: string; defaultValue?: MemberRole }) {
  return (
    <Select id={id} name="role" defaultValue={defaultValue}>
      {MEMBER_ROLES.map((r) => (
        <option key={r} value={r}>
          {d.roles[r]}
        </option>
      ))}
    </Select>
  );
}
