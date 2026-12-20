import { CalendarClock, Lock, ShieldCheck, ShieldOff } from "lucide-react";
import { getDict } from "@/i18n";
import { dateLabel, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, Button, Card, CardTitle, EmptyState, PageHeader } from "@/ui";
import { createEvent, setEventStatus, updateEvent } from "../../actions";
import { EventForm } from "./event-form";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const d = await getDict();
  const api = await insurance();
  const [events, members] = await Promise.all([api.events.list(), api.members.list()]);
  const activeMembers = members.filter((m) => m.status === "ACTIVE").length;

  return (
    <>
      <PageHeader title={d.events.title} subtitle={d.events.subtitle} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          {events.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title={d.events.empty} hint={d.events.emptyHint} />
          ) : (
            events.map((e) => (
              <Card key={e.id} className={e.status === "INACTIVE" ? "opacity-70" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold">{e.label}</h2>
                      {e.locked && (
                        <Badge tone="primary">
                          <Lock className="h-3 w-3" />
                          {d.events.locked}
                        </Badge>
                      )}
                      {e.status === "INACTIVE" ? (
                        <Badge>{d.common.inactive}</Badge>
                      ) : !e.usableToday ? (
                        <Badge tone="warn">{d.events.notYetActive}</Badge>
                      ) : (
                        <Badge tone="ok">{d.common.active}</Badge>
                      )}
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-mute">{e.fixedShare !== null ? d.events.fixedShare : d.events.amount}</dt>
                        <dd className="tabular text-base font-bold">{money(d, e.fixedShare ?? e.amount)}</dd>
                      </div>
                      <div>
                        <dt className="text-mute">{d.events.delay}</dt>
                        <dd className="text-base font-bold">
                          {e.delayMonths} {d.common.months}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-mute">{d.events.activeFrom}</dt>
                        <dd className="flex items-center gap-1 text-base font-bold">
                          <CalendarClock className="h-4 w-4 text-mute" />
                          {e.activeFrom ? dateLabel(d, e.activeFrom) : d.events.immediately}
                        </dd>
                      </div>
                    </dl>
                    {e.fixedPayoutPreview !== null && (
                      <p className="mt-3 text-sm text-primary-strong">
                        → {money(d, e.fixedShare!)} × {activeMembers} = <strong>{money(d, e.fixedPayoutPreview)}</strong>
                      </p>
                    )}
                  </div>
                  <form action={setEventStatus}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="status" value={e.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
                    <Button variant="ghost" className="border border-line">
                      {e.status === "ACTIVE" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                      {e.status === "ACTIVE" ? d.common.deactivate : d.common.activate}
                    </Button>
                  </form>
                </div>
                <details className="group mt-4 border-t border-line pt-3">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{d.common.edit}</summary>
                  <div className="mt-3 max-w-xl">
                    <EventForm d={d} action={updateEvent} activeMembers={activeMembers} defaults={e} locked={e.locked} submitLabel={d.common.save} />
                  </div>
                </details>
              </Card>
            ))
          )}
        </div>
        <Card className="h-fit">
          <CardTitle>{d.events.create}</CardTitle>
          <EventForm d={d} action={createEvent} activeMembers={activeMembers} submitLabel={d.common.add} />
        </Card>
      </div>
    </>
  );
}
