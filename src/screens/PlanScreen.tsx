import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, rectIntersection,
  TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection,
} from '@dnd-kit/core';
import { ArrowDown, ArrowUp, Check, CircleAlert, Copy, FileSpreadsheet, FileUp, GripVertical, NotebookPen, Plus, ShoppingCart, Table2, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DateRange } from '../components/DateRange';
import { DayNoteDialog } from '../components/DayNoteDialog';
import { DayPartiesDialog, PartyTag } from '../components/DayPartiesDialog';
import { ImportMenuDialog } from '../components/ImportMenuDialog';
import { MealDialog } from '../components/MealDialog';
import { RecipePicker } from '../components/RecipePicker';
import { Button, IconButton, PageHeader } from '../components/ui';
import { COURSES, MAX_DAYS, REST } from '../constants';
import { fillSuggested, makeCtx, mealConflicts, overAssigned, partyName, portionTotals, uncheckableDiners, uncoveredParties, unresolvedInDay } from '../lib/calc';
import { copyAndOpen, downloadFile, menuHtml, menuText, menuXlsx } from '../lib/export';
import { formatDay, formatNumber, plural } from '../lib/format';
import {
  addMeal, allMeals, dayLabel, duplicateDay, moveDay, moveMeal, removeDay, swapMeals,
} from '../lib/plan';
import { useStore } from '../store';
import type { AppState, CourseId, Day, PlannedMeal } from '../types';

type DragData = { type: 'meal'; meal: PlannedMeal } | { type: 'day'; day: Day; index: number };
type DropData =
  | { type: 'meal'; mealId: string }
  | { type: 'slot'; dayId: string; course: CourseId }
  | { type: 'day'; index: number };

/** Den padá jen na den. Jídlo má přednost před chodem, ve kterém leží. */
const collision: CollisionDetection = (args) => {
  const isDay = (args.active.data.current as DragData)?.type === 'day';
  const droppableContainers = args.droppableContainers.filter(
    (c) => ((c.data.current as DropData)?.type === 'day') === isDay,
  );
  const scoped = { ...args, droppableContainers };
  if (isDay) return closestCenter(scoped);
  const hits = args.pointerCoordinates ? pointerWithin(scoped) : rectIntersection(scoped);
  const typeOf = (id: unknown) =>
    (droppableContainers.find((c) => c.id === id)?.data.current as DropData | undefined)?.type;
  const meals = hits.filter((h) => typeOf(h.id) === 'meal');
  return meals.length ? meals : hits;
};

const unresolvedCount = (state: AppState) => {
  const ctx = makeCtx(state);
  return state.plan.days.reduce((sum, d) => sum + unresolvedInDay(ctx, d).length, 0);
};

export function PlanScreen() {
  const { state, ctx, update } = useStore();
  const { plan } = state;
  const [openMeal, setOpenMeal] = useState<string | null>(null);
  const [partiesOf, setPartiesOf] = useState<string | null>(null);
  const [noteOf, setNoteOf] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [sheets, setSheets] = useState<'ok' | 'chyba' | null>(null);
  const [picker, setPicker] = useState<{ dayId: string; course: CourseId } | null>(null);
  const [dragged, setDragged] = useState<DragData | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const totals = portionTotals(state);
  const unresolved = plan.days.reduce((sum, d) => sum + unresolvedInDay(ctx, d).length, 0);
  const unchecked = uncheckableDiners(state);

  const fillable = useMemo(() => unresolvedCount(fillSuggested(state)) < unresolvedCount(state), [state]);
  const empty = new Set(allMeals(state).map((l) => l.meal.recipeId).filter((id) => !ctx.recipes.get(id)?.items.length)).size;

  const toSheets = () =>
    copyAndOpen(menuHtml(state), menuText(state), 'https://sheets.new').then(() => setSheets('ok'), () => setSheets('chyba'));

  const firstUnresolved = () => {
    const hit = allMeals(state).find((l) => mealConflicts(ctx, l.meal, l.day).some((c) => !c.resolved));
    if (hit) setOpenMeal(hit.meal.id);
  };

  const describe = (data?: DragData) =>
    data?.type === 'meal' ? ctx.recipes.get(data.meal.recipeId)?.name ?? 'jídlo' : data ? `den ${data.index + 1}` : '';
  const describeTarget = (data?: DropData) => {
    if (!data) return 'mimo jídelníček';
    if (data.type === 'day') return `den ${data.index + 1}`;
    if (data.type === 'slot')
      return `den ${plan.days.findIndex((d) => d.id === data.dayId) + 1}, ${COURSES.find((c) => c.id === data.course)!.name}`;
    const target = allMeals(state).find((l) => l.meal.id === data.mealId);
    return `prohodit s jídlem ${target ? ctx.recipes.get(target.meal.recipeId)?.name : ''}`;
  };

  return (
    <>
      <PageHeader title="Jídelníček">
        <DateRange />
        <Button onClick={() => setImporting(true)}><FileUp size={16} aria-hidden />Načíst tabulku</Button>
        <Button onClick={() => downloadFile('jidelnicek.xlsx', menuXlsx(state))}><FileSpreadsheet size={16} aria-hidden />Stáhnout tabulku</Button>
        <Button onClick={toSheets}><Table2 size={16} aria-hidden />Tabulky Google</Button>
      </PageHeader>

      {sheets && (
        <p role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-line bg-white px-4 py-2 text-sm print:hidden">
          {sheets === 'ok' ? 'Jídelníček je zkopírovaný. V nové tabulce klikni do první buňky a vlož ho (Ctrl+V).' : 'Kopírování se nepovedlo. Stáhni tabulku a nahraj ji na Disk Google.'}
          <Button onClick={() => setSheets(null)}>Skrýt</Button>
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm print:hidden">
        <span>
          <strong>{plural(totals.people, 'strávník', 'strávníci', 'strávníků')}</strong>, vaří se na {formatNumber(totals.portions, 1)} standardních porcí
        </span>
        {unresolved > 0 ? (
          <button type="button" onClick={firstUnresolved} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line bg-white px-3 font-medium hover:bg-leaf">
            <CircleAlert size={17} className="text-warn" aria-hidden />
            Chybí {plural(unresolved, 'náhrada', 'náhrady', 'náhrad')}, ukázat první
          </button>
        ) : (
          <span className="inline-flex min-h-10 items-center gap-2 font-medium text-ok"><Check size={17} aria-hidden />Všechny náhrady jsou vyřešené</span>
        )}
        {unresolved > 0 && fillable && (
          <Button onClick={() => update(fillSuggested, { toast: 'Doporučené náhrady doplněné, zkontroluj je' })}>Doplnit doporučené náhrady</Button>
        )}
        {empty > 0 && <span className="text-muted">Bez surovin: {plural(empty, 'jídlo', 'jídla', 'jídel')}. Nejsou v nákupu a nehlídají se u nich alergeny.</span>}
        {unchecked.length > 0 && (
          <span className="text-muted">
            Ručně ohlídej: {unchecked.map((d) => d.name).join(', ')}
          </span>
        )}
      </div>

      <h1 className="mb-3 hidden text-xl font-bold print:block">{plan.name}: jídelníček</h1>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{
          screenReaderInstructions: { draggable: 'Mezerníkem uchopíš, šipkami přesuneš, mezerníkem pustíš, klávesou Escape zrušíš.' },
          announcements: {
            onDragStart: ({ active }) => `Uchopeno: ${describe(active.data.current as DragData)}`,
            onDragOver: ({ over }) => `Cíl: ${describeTarget(over?.data.current as DropData)}`,
            onDragEnd: ({ over }) => `Puštěno: ${describeTarget(over?.data.current as DropData)}`,
            onDragCancel: () => 'Přesun zrušen',
          },
        }}
        onDragStart={({ active }) => setDragged(active.data.current as DragData)}
        onDragCancel={() => setDragged(null)}
        onDragEnd={({ active, over }) => {
          setDragged(null);
          const from = active.data.current as DragData;
          const to = over?.data.current as DropData | undefined;
          if (!to) return;
          if (from.type === 'day') {
            if (to.type === 'day' && to.index !== from.index)
              update((s) => moveDay(s, from.day.id, to.index), { toast: `Den přesunut na ${to.index + 1}. místo` });
          } else if (to.type === 'meal') {
            if (to.mealId !== from.meal.id) update((s) => swapMeals(s, from.meal.id, to.mealId), { toast: 'Jídla prohozena' });
          } else if (to.type === 'slot') {
            const inSlot = plan.days.find((d) => d.id === to.dayId)?.meals[to.course].some((m) => m.id === from.meal.id);
            if (!inSlot) update((s) => moveMeal(s, from.meal.id, to.dayId, to.course), { toast: 'Jídlo přesunuto' });
          }
        }}
      >
        <div className="mb-2 hidden grid-cols-[9.5rem_repeat(5,minmax(0,1fr))] gap-px px-px text-sm font-semibold text-muted lg:grid print:grid" aria-hidden>
          <span />
          {COURSES.map((c) => (
            <span key={c.id} data-course={c.id} className="mx-2 rounded border border-(--course-line) bg-(--course) px-2.5 py-0.5 text-ink">{c.name}</span>
          ))}
        </div>
        <ol className="grid gap-3 print:gap-1">
          {plan.days.map((day, index) => (
            <DayRow
              key={day.id} day={day} index={index} dragged={dragged}
              onOpen={setOpenMeal} onNote={() => setNoteOf(day.id)} onParties={() => setPartiesOf(day.id)} onAdd={(course) => setPicker({ dayId: day.id, course })}
            />
          ))}
        </ol>
        <DragOverlay dropAnimation={null}>
          {dragged && (
            <div className="w-fit max-w-64 rotate-2 rounded-md border-2 border-forest bg-white px-3 py-2 text-sm font-semibold shadow-xl">
              {dragged.type === 'day' ? dayLabel(state, dragged.index) : describe(dragged)}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {openMeal && <MealDialog key={openMeal} mealId={openMeal} onClose={() => setOpenMeal(null)} />}
      {partiesOf && <DayPartiesDialog key={partiesOf} dayId={partiesOf} onClose={() => setPartiesOf(null)} />}
      {noteOf && <DayNoteDialog key={noteOf} dayId={noteOf} onClose={() => setNoteOf(null)} />}
      {importing && <ImportMenuDialog onClose={() => setImporting(false)} />}
      {picker && (
        <RecipePicker
          day={plan.days.find((d) => d.id === picker.dayId)!}
          course={picker.course}
          onClose={() => setPicker(null)}
          onPick={(recipeId, partyId) => {
            update((s) => addMeal(s, picker.dayId, picker.course, recipeId, partyId));
            setPicker(null);
          }}
        />
      )}
    </>
  );
}

function DayRow({ day, index, dragged, onOpen, onNote, onParties, onAdd }: {
  day: Day; index: number; dragged: DragData | null; onOpen: (id: string) => void;
  onNote: () => void; onParties: () => void; onAdd: (course: CourseId) => void;
}) {
  const { state, ctx, update } = useStore();
  const { days, startDate } = state.plan;
  const drag = useDraggable({ id: `day:${day.id}`, data: { type: 'day', day, index } satisfies DragData });
  const drop = useDroppable({ id: `drop-day:${day.id}`, data: { type: 'day', index } satisfies DropData });
  const unresolved = unresolvedInDay(ctx, day);
  const tooMany = overAssigned(state, day);
  const isTarget = drop.isOver && dragged?.type === 'day' && dragged.index !== index;
  const name = `den ${index + 1}`;

  return (
    <li
      ref={drop.setNodeRef}
      className={`relative overflow-hidden rounded-lg border bg-line lg:grid lg:grid-cols-[9.5rem_repeat(5,minmax(0,1fr))] lg:gap-px print:grid print:break-inside-avoid print:grid-cols-[6rem_repeat(5,minmax(0,1fr))] ${
        isTarget ? 'border-forest ring-3 ring-forest/40' : 'border-line'
      } ${drag.isDragging ? 'opacity-40' : ''}`}
    >
      <div
        ref={drag.setNodeRef} {...drag.listeners}
        className="flex cursor-grab touch-manipulation flex-wrap items-center gap-x-2 bg-leaf p-2 lg:flex-col lg:items-start print:bg-white"
      >
        <div className="flex items-center gap-1">
          <button
            type="button" ref={drag.setActivatorNodeRef} {...drag.attributes} aria-label={`Přetáhnout ${name}`}
            className="grid size-8 cursor-grab place-items-center rounded text-muted hover:bg-white print:hidden"
          ><GripVertical size={17} /></button>
          <div>
            <h2 className="leading-tight font-bold">{index + 1}. den</h2>
            <p className="text-sm text-muted">{formatDay(startDate, index)}</p>
          </div>
        </div>
        {unresolved.length > 0 && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-medium text-muted lg:mt-1 print:hidden"
          >
            <CircleAlert size={13} className="text-warn" aria-hidden />Chybí {plural(unresolved.length, 'náhrada', 'náhrady', 'náhrad')}
          </span>
        )}
        {day.parties.length > 0 && (
          <div className="flex max-w-full flex-wrap gap-1 lg:mt-1.5">
            {[REST, ...day.parties.map((p) => p.id)].map((id) => <PartyTag key={id} day={day} partyId={id} />)}
          </div>
        )}
        {tooMany.length > 0 && <p className="w-full text-xs font-semibold text-danger lg:mt-1 print:hidden">Ve skupinách je víc lidí než v táboře. Uprav počty.</p>}
        <button
          type="button" onClick={onParties} aria-label={`Skupiny: ${name}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-forest hover:bg-white lg:mt-1 print:hidden"
        ><Users size={15} aria-hidden />{day.parties.length ? 'Upravit skupiny' : 'Rozdělit tábor'}</button>
        <button
          type="button" onClick={onNote} aria-label={`Poznámka a nákup: ${name}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-forest hover:bg-white print:hidden"
        ><NotebookPen size={15} aria-hidden />Poznámka</button>
        <div className="ml-auto flex lg:mt-auto lg:ml-0 lg:grid lg:grid-cols-4 print:hidden">
          <IconButton label={`Posunout ${name} výš`} className="size-8" disabled={index === 0}
            onClick={() => update((s) => moveDay(s, day.id, index - 1))}><ArrowUp size={16} /></IconButton>
          <IconButton label={`Posunout ${name} níž`} className="size-8" disabled={index === days.length - 1}
            onClick={() => update((s) => moveDay(s, day.id, index + 1))}><ArrowDown size={16} /></IconButton>
          <IconButton label={`Duplikovat ${name}`} className="size-8" disabled={days.length >= MAX_DAYS}
            onClick={() => update((s) => duplicateDay(s, day.id), { toast: `${index + 1}. den zkopírován` })}><Copy size={16} /></IconButton>
          <IconButton label={`Smazat ${name}`} className="size-8" disabled={days.length === 1}
            onClick={() => update((s) => removeDay(s, day.id), { toast: `${index + 1}. den smazán` })}><Trash2 size={16} /></IconButton>
        </div>
      </div>
      {COURSES.map((course) => (
        <Slot
          key={course.id} day={day} course={course.id} courseName={course.name} dayName={name}
          dragging={dragged?.type === 'meal'} onOpen={onOpen} onAdd={() => onAdd(course.id)}
        />
      ))}
      {(day.note || day.shoppingDay) && (
        <button type="button" onClick={onNote} aria-label={`Upravit poznámku: ${name}`} className="mt-px flex w-full flex-wrap gap-x-5 gap-y-0.5 bg-white px-3 py-2 text-left text-sm text-muted hover:bg-leaf lg:col-span-6 lg:mt-0 print:col-span-6 print:py-0.5">
          {day.shoppingDay && <span className="inline-flex items-center gap-1.5 font-semibold text-forest"><ShoppingCart size={15} aria-hidden />Nákup</span>}
          {day.note.split('\n').filter(Boolean).map((line, i) => <span key={i}>{line}</span>)}
        </button>
      )}
    </li>
  );
}

function Slot({ day, course, courseName, dayName, dragging, onOpen, onAdd }: {
  day: Day; course: CourseId; courseName: string; dayName: string; dragging: boolean;
  onOpen: (id: string) => void; onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${day.id}:${course}`, data: { type: 'slot', dayId: day.id, course } satisfies DropData,
  });
  const { state } = useStore();
  const missing = uncoveredParties(state, day, course);
  return (
    <section
      ref={setNodeRef} data-course={course} aria-label={`${courseName}, ${dayName}`}
      className={`mt-px flex min-h-14 gap-2 p-2 lg:mt-0 lg:min-h-32 lg:flex-col ${isOver ? 'bg-leaf' : 'bg-white'} print:min-h-0`}
    >
      <h3 className="w-22 shrink-0 self-start rounded border border-(--course-line) bg-(--course) px-1.5 py-1.5 text-sm leading-tight lg:sr-only print:sr-only">{courseName}</h3>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {day.meals[course].map((meal) => <MealCard key={meal.id} meal={meal} day={day} onOpen={() => onOpen(meal.id)} />)}
        {missing.length > 0 && (
          <p className="px-1 text-xs font-semibold text-warn print:hidden">Chybí jídlo: {missing.map((id) => partyName(day, id)).join(', ')}</p>
        )}
        <button
          type="button" onClick={onAdd} aria-label={`Přidat jídlo: ${courseName}, ${dayName}`}
          className={`flex min-h-9 items-center justify-center gap-1 rounded-md text-sm text-muted transition-colors hover:bg-leaf hover:text-forest print:hidden ${
            day.meals[course].length ? '' : 'flex-1 border border-dashed border-[#a3b8a4]'
          }`}
        >
          {dragging ? 'Přesunout sem' : <><Plus size={16} aria-hidden />Přidat</>}
        </button>
      </div>
    </section>
  );
}

function MealCard({ meal, day, onOpen }: { meal: PlannedMeal; day: Day; onOpen: () => void }) {
  const { ctx } = useStore();
  const drag = useDraggable({ id: `meal:${meal.id}`, data: { type: 'meal', meal } satisfies DragData });
  const drop = useDroppable({ id: `drop-meal:${meal.id}`, data: { type: 'meal', mealId: meal.id } satisfies DropData });
  const conflicts = mealConflicts(ctx, meal, day);
  const open = conflicts.filter((c) => !c.resolved);
  const severe = open.some((c) => c.severity === 'zavazna');
  const names = [...new Set(open.map((c) => c.diner.name))];
  const recipe = ctx.recipes.get(meal.recipeId);
  const recipeName = recipe?.name ?? 'Neznámý recept';
  const swapping = drop.isOver && !drag.isDragging;

  return (
    <div
      ref={(el) => { drag.setNodeRef(el); drop.setNodeRef(el); }}
      {...drag.listeners}
      className={`flex cursor-grab touch-manipulation items-start rounded-md border transition-shadow select-none ${
        swapping ? 'border-forest bg-leaf ring-3 ring-forest/40'
          : 'border-(--course-line) bg-(--course) hover:border-forest/60'
      } ${drag.isDragging ? 'opacity-40' : ''} print:border-0 print:bg-white`}
    >
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 rounded-md py-1.5 pl-2.5 text-left text-sm print:p-0">
        <span className="block leading-snug font-medium break-words">{recipeName}{recipe?.marks && <span className="ml-1 whitespace-nowrap">{recipe.marks}</span>}</span>
        <PartyTag day={day} partyId={meal.partyId} />
        {swapping ? (
          <span className="mt-0.5 block text-xs font-semibold text-forest">Prohodit jídla</span>
        ) : open.length > 0 ? (
          <span className={`mt-0.5 flex items-start gap-1 text-xs ${severe ? 'font-semibold text-ink' : 'font-medium text-muted'}`}>
            <CircleAlert size={13} className="mt-px shrink-0 text-warn" aria-label={severe ? 'Chybí náhrada, závažná alergie:' : 'Chybí náhrada:'} />{names.join(', ')}
          </span>
        ) : conflicts.length > 0 ? (
          <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-ok"><Check size={13} aria-hidden />Náhrady zajištěné</span>
        ) : null}
      </button>
      <button
        type="button" ref={drag.setActivatorNodeRef} {...drag.attributes} aria-label={`Přetáhnout jídlo ${recipeName}`}
        className="grid h-9 w-7 shrink-0 cursor-grab place-items-center rounded text-muted print:hidden"
      ><GripVertical size={15} /></button>
    </div>
  );
}
