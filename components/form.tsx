import { useId, type ComponentProps, type ReactNode } from 'react'
import type { Person } from '@/data/people'
import type { Kept } from '@/lib/kept'
import { mark } from '@/lib/manage'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { PictureButton } from './picture-button'
import { SizeCheck } from './size-check'
import { VideoButton } from './video-button'
import { PageHead } from './ui'

// The pieces of the hub's forms: a card, labelled fields, a row of buttons. A form is a plain
// `<form action={serverAction}>` and works without JavaScript; what a field may hold is told
// to the browser here (required, pattern, type, and the length of an address or a signup's
// name: no other text has a limit) and checked again by the action. A form that its action
// did not save comes back as it was sent (lib/kept.ts): each field given `kept` shows what was
// typed into it, and `Refused` says why nothing was saved; one that holds more than a Save
// takes stays in place (`SizeCheck`).

const LABEL = 'text-[17px] font-bold'
const INPUT = 'input-box w-full px-3 py-2.5 leading-[1.45]'

/**
 * The frame of a form; `notice` says why it came back, marked in red, and so does `kept` of a
 * form that came back unsaved (`Refused`).
 */
export function FormCard({
  action,
  notice,
  kept,
  testId,
  children,
}: {
  action: (formData: FormData) => Promise<void>
  notice?: string
  kept?: Kept | null
  testId: string
  children: ReactNode
}) {
  return (
    <form
      action={action}
      className="flex flex-col gap-5 panel p-[18px] sm:p-6"
      data-testid={testId}
    >
      {notice && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {notice}
        </p>
      )}
      <Refused kept={kept} />
      <SizeCheck />
      {children}
    </form>
  )
}

/**
 * Why a form came back unsaved (lib/kept.ts): "Nothing was saved.", or what else `title` says
 * where something was, and each reason in plain words, which names the field ("The title is
 * empty."). Marked in red, as a form's notice is.
 */
export function Refused({
  kept,
  className = '',
  title = 'Nothing was saved.',
}: {
  kept?: Kept | null
  className?: string
  title?: string
}) {
  if (!kept || kept.said.length === 0) return null
  return (
    <div role="status" className={`border-l-4 border-red pl-3 ${className}`} data-testid="notice">
      <p className="font-bold" data-testid="notice-title">
        {title}
      </p>
      {kept.said.map((line) => (
        <p key={line} data-testid="refused">
          {line}
        </p>
      ))}
    </div>
  )
}

/**
 * What a form that came back unsaved held, where its page can no longer show the form (whoever
 * sent it may no longer change it, or it is gone): why, under `title` (`Refused`), and each of
 * its texts (`fields`, by name, with their labels), to copy.
 */
export function KeptTexts({
  kept,
  fields,
  title,
}: {
  kept: Kept
  fields: Record<string, string>
  title?: string
}) {
  return (
    <div className="flex flex-col gap-5 panel p-[18px] sm:p-6" data-testid="kept-texts">
      <Refused kept={kept} title={title} />
      {Object.entries(fields).map(([name, label]) => {
        const text = kept.value(name)
        return text ? (
          <TextArea key={name} name={name} label={label} defaultValue={text} rows={3} readOnly />
        ) : null
      })}
    </div>
  )
}

/**
 * A page that cannot show the form that came back to it: `KeptTexts` alone, under the title
 * "Not saved", or `heading` where something was (an acceptance whose welcome did not go).
 */
export function NotSaved({
  person,
  kept,
  fields,
  heading = 'Not saved',
  title,
}: {
  person: Person
  kept: Kept
  fields: Record<string, string>
  heading?: string
  title?: string
}) {
  return (
    <HubFrame person={person}>
      <PageHead title={heading} />
      <KeptTexts kept={kept} fields={fields} title={title} />
    </HubFrame>
  )
}

/** A form's last row: its buttons, and to the right a link (`ml-auto`). */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

/**
 * What a form shows when it is opened, as marks: its action then writes only the fields its
 * user changed (`changed` in lib/manage.ts), and takes back nothing that another has saved
 * while the form stood open. A form that came back unsaved (`kept`) carries the marks it was
 * opened with.
 */
export function Marks({
  of,
  kept,
}: {
  of: Record<string, string | number | boolean | null>
  kept?: Kept | null
}) {
  return Object.entries(of).map(([field, value]) => (
    <input
      key={field}
      type="hidden"
      name={`was.${field}`}
      value={kept?.value(`was.${field}`) ?? mark(value)}
    />
  ))
}

/**
 * `optional` says so beside the label: a field that may stay empty. `kept`: the form came back
 * unsaved, and the field shows what was typed into it.
 */
type Field = {
  name: string
  label: string
  defaultValue: string
  optional?: boolean
  kept?: Kept | null
}

function Optional() {
  return <span className="font-normal text-muted"> (optional)</span>
}

/** For a `pattern`: something besides spaces, which `required` alone does not ask for. */
export const NOT_BLANK = '.*\\S.*'

/**
 * A line of small print: between a label and its field, where a field needs a word, or below
 * a box to tick (CLAUDE.md, rule 5).
 */
export function Note({ of, children }: { of: string; children: ReactNode }) {
  return (
    <p className="text-[15px] text-muted" data-testid={`${of}-note`}>
      {children}
    </p>
  )
}

/**
 * One line. `before` stands in front of the field: the part of an address that is given;
 * `after` behind it: the part of a name that is given ("for a Pause" behind a group's town).
 * `note` stands between the label and the field, where a field is filled in only by
 * exception: what there is without it (a project's application questions).
 */
export function TextField({
  name,
  label,
  defaultValue,
  optional,
  kept,
  before,
  after,
  note,
  ...input
}: Field & { before?: string; after?: string; note?: ReactNode } & Pick<
    ComponentProps<'input'>,
    'type' | 'required' | 'autoComplete' | 'inputMode' | 'pattern' | 'maxLength' | 'min' | 'max'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <Optional />}
      </label>
      {note && <Note of={name}>{note}</Note>}
      <div className="flex items-center gap-2">
        {before && <span className="flex-none text-muted">{before}</span>}
        <input
          id={id}
          name={name}
          defaultValue={kept?.value(name) ?? defaultValue}
          className={INPUT}
          {...input}
        />
        {after && <span className="flex-none text-muted">{after}</span>}
      </div>
    </div>
  )
}

/**
 * Beside the label of a field whose text is markdown (rendered by components/markdown.tsx): a
 * small icon whose hover and focus show the basics (the project ",create hub v2", Spec 14.5;
 * CLAUDE.md, rule 5). No script: the line shows while the icon, its peer, is hovered or has the
 * focus, which a tap gives it too.
 */
function MarkdownHint() {
  const id = useId()
  const code = 'font-mono text-[13px]'
  return (
    <>
      <span
        tabIndex={0}
        aria-label="Markdown"
        aria-describedby={id}
        className="peer inline-flex cursor-help text-muted hover:text-ink focus:text-ink focus:outline-none"
        data-testid="markdown-hint"
      >
        <Icon name="info" />
      </span>
      <span
        role="tooltip"
        id={id}
        className="invisible absolute top-full left-0 z-20 mt-1 max-w-full panel px-3 py-2 shadow-lg text-[15px] font-normal text-ink peer-hover:visible peer-focus:visible"
        data-testid="markdown-basics"
      >
        Markdown: <code className={code}>**bold**</code>, <code className={code}>*italic*</code>,{' '}
        <code className={code}>[a link](https://…)</code>, <code className={code}>- a list</code>,{' '}
        <code className={code}>## a heading</code>
      </span>
    </>
  )
}

/**
 * Several lines; it grows with its text where the browser can do that. `note` as above, or
 * a line the application names (P 11.3). `markdown`: its text is markdown, which the icon
 * beside its label says (`MarkdownHint`), and "Add a picture" at the label's end puts a picture
 * into it (components/picture-button.tsx; rule 68), "Add a video" a video
 * (components/video-button.tsx). `unlabelled`: the label is a screen reader's alone,
 * where what stands around the field says what it is (an email's text below its sender and
 * subject: components/email-draft.tsx).
 */
export function TextArea({
  name,
  label,
  defaultValue,
  rows = 5,
  note,
  optional,
  kept,
  markdown,
  unlabelled,
  testId,
  ...textarea
}: Field & {
  rows?: number
  note?: ReactNode
  markdown?: boolean
  unlabelled?: boolean
  testId?: string
} & Pick<ComponentProps<'textarea'>, 'required' | 'maxLength' | 'readOnly'>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      {unlabelled ? (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      ) : (
        <div className="relative flex flex-wrap items-center gap-2">
          <label htmlFor={id} className={LABEL}>
            {label}
            {optional && <Optional />}
          </label>
          {markdown && <MarkdownHint />}
          {markdown && <PictureButton field={id} />}
          {markdown && <VideoButton field={id} />}
        </div>
      )}
      {note && <Note of={name}>{note}</Note>}
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={kept?.value(name) ?? defaultValue}
        className={`${INPUT} field-sizing-content resize-y`}
        // `rows` no longer counts where the field grows with its text: its height when empty.
        style={{ minHeight: `calc(${rows} * 1.45em + 24px)` }}
        data-testid={testId}
        {...textarea}
      />
    </div>
  )
}

/**
 * A box to tick, its label beside it. `className` places it. Of a form that came back unsaved
 * (`kept`), ticked as it was sent: a box that is not ticked sends nothing of its own (a hidden
 * field of the same name before it may send an empty value, which is no tick).
 */
export function CheckBox({
  name,
  label,
  defaultChecked = false,
  kept,
  required,
  testId,
  className = '',
}: {
  name: string
  label: string
  defaultChecked?: boolean
  kept?: Kept | null
  required?: boolean
  testId: string
  className?: string
}) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 ${LABEL} ${className}`}>
      <input
        type="checkbox"
        name={name}
        defaultChecked={kept ? kept.values(name).includes('on') : defaultChecked}
        required={required}
        className="size-5 flex-none accent-ink"
        data-testid={testId}
      />
      {label}
    </label>
  )
}

/** One of a few: radio buttons in a row, each a box of its own; `hidden` while it is settled. */
export function Choice({
  name,
  legend,
  options,
  defaultValue,
  kept,
  hidden,
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  options: Record<string, string>
  defaultValue: string | null
  kept?: Kept | null
  hidden?: boolean
  testId: string
}) {
  const picked = kept?.value(name) ?? defaultValue
  return (
    <fieldset hidden={hidden}>
      <legend className={`${LABEL} mb-2`}>{legend}</legend>
      <div className="flex flex-wrap gap-2" data-testid={testId}>
        {Object.entries(options).map(([value, label]) => (
          <label
            key={value}
            className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3.5 py-[9px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
          >
            <input
              type="radio"
              name={name}
              value={value}
              required
              defaultChecked={value === picked}
              className="size-5 accent-blue"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Any of several, as tags to pick: each a box to tick that shows as a tag, ink once picked.
 * Ink, because a form may hold many picked tags, and they should tip no screen's balance of
 * red and blue. That at least one is picked the browser cannot ask for: the action does.
 * `note` stands between the legend and the tags, as a field's does.
 */
export function TagPicker({
  name,
  legend,
  tags,
  picked: stored = [],
  kept,
  note,
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  tags: Record<string, string>
  picked?: readonly string[]
  kept?: Kept | null
  note?: ReactNode
  testId: string
}) {
  const picked = kept ? kept.values(name) : stored
  return (
    <fieldset>
      <legend className={`${LABEL} ${note ? 'mb-1.5' : 'mb-2'}`}>{legend}</legend>
      {note && (
        <div className="mb-2">
          <Note of={name}>{note}</Note>
        </div>
      )}
      <div className="flex flex-wrap gap-2" data-testid={testId}>
        {Object.entries(tags).map(([value, label]) => (
          <label
            key={value}
            className="relative inline-flex cursor-pointer items-center rounded-full border-2 border-line bg-paper px-3 py-1.5 text-[15px] font-semibold hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
          >
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={picked.includes(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
