import { useEffect, useRef, useState } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { AlertCircle, Clock, Play } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FilledButton,
  OutlinedButton,
  TextButton,
  useConfirm,
} from '@/components'
import {
  completeGroupPython,
  runGroupPython,
  type Group,
  type PythonRunResult,
} from '@/client'
import { monaco } from '@/lib/monaco'

// What a new script starts from: Pycron calls main() and stores what it
// returns as the variable's value.
export const SCRIPT_TEMPLATE = `def main():
    # Il valore restituito diventa il valore della variabile.
    return None
`

// Jedi's completion types, as Monaco icons.
const COMPLETION_KINDS: Record<string, monaco.languages.CompletionItemKind> = {
  module: monaco.languages.CompletionItemKind.Module,
  class: monaco.languages.CompletionItemKind.Class,
  function: monaco.languages.CompletionItemKind.Function,
  instance: monaco.languages.CompletionItemKind.Variable,
  keyword: monaco.languages.CompletionItemKind.Keyword,
  statement: monaco.languages.CompletionItemKind.Variable,
  param: monaco.languages.CompletionItemKind.Variable,
  path: monaco.languages.CompletionItemKind.File,
  property: monaco.languages.CompletionItemKind.Property,
}

interface ScriptEditorDialogProps {
  open: boolean
  // The variable form's script, edited here and handed back by onApply.
  value: string
  // The group picked in the form: runs and completions go to py-scripts on
  // its server, where Pycron will run the script once deployed.
  group: Group | undefined
  // Shown in the header.
  title: string
  onApply: (script: string) => void
  onClose: () => void
}

type Outcome =
  | { kind: 'ok'; result: PythonRunResult; code: string; at: Date }
  | { kind: 'error' }

// Full-screen Monaco editor for a python variable's script, with a panel
// that runs the code as typed on the group's server. Nothing is saved
// here: Applica puts the code back in the variable form, which the edit
// dialog saves like any other field.
const ScriptEditorDialog: React.FC<ScriptEditorDialogProps> = ({
  open,
  value,
  group,
  title,
  onApply,
  onClose,
}) => {
  const { confirm, confirmDialog } = useConfirm()
  const [code, setCode] = useState(value)
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  // Completions are registered once per editor, but must ask the group
  // currently picked.
  const groupIdRef = useRef(group?.id)
  groupIdRef.current = group?.id
  const providerRef = useRef<monaco.IDisposable | null>(null)

  useEffect(() => {
    if (!open) return
    setCode(value || SCRIPT_TEMPLATE)
    setOutcome(null)
  }, [open, value])

  useEffect(() => () => providerRef.current?.dispose(), [])

  const dirty = code !== (value || SCRIPT_TEMPLATE)

  const handleMount: OnMount = (editor) => {
    providerRef.current?.dispose()
    providerRef.current = monaco.languages.registerCompletionItemProvider(
      'python',
      {
        triggerCharacters: ['.'],
        provideCompletionItems: async (model, position) => {
          // The provider is per language: answer only for this editor.
          if (model !== editor.getModel() || groupIdRef.current == null)
            return { suggestions: [] }
          const word = model.getWordUntilPosition(position)
          const range = new monaco.Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            word.endColumn,
          )
          const items = await completeGroupPython(
            groupIdRef.current,
            model.getValue(),
            position.lineNumber,
            position.column - 1,
          )
          return {
            suggestions: items.map((item) => ({
              label: item.label,
              insertText: item.insertText,
              kind:
                COMPLETION_KINDS[item.kind] ??
                monaco.languages.CompletionItemKind.Text,
              range,
            })),
          }
        },
      },
    )
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
      document.getElementById('script-run-button')?.click(),
    )
    editor.focus()
  }

  const run = async () => {
    if (!group || running) return
    setRunning(true)
    const result = await runGroupPython(group.id, code)
    setRunning(false)
    setOutcome(
      result ? { kind: 'ok', result, code, at: new Date() } : { kind: 'error' },
    )
  }

  const requestClose = async () => {
    if (
      dirty &&
      !(await confirm({
        title: 'Modifiche allo script non applicate',
        description:
          'Le modifiche allo script andranno perse. Vuoi chiudere l’editor?',
        confirmLabel: 'Chiudi',
        destructive: true,
      }))
    )
      return
    onClose()
  }

  const serverIp = group?.serverIp?.trim()

  return (
    <Dialog open={open} onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="top-[3vh] translate-y-0 w-[96vw] sm:max-w-[96vw] h-[94vh] p-0 gap-0 grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border">
          <DialogTitle>Script Python</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] min-h-0">
          <div className="min-h-[40vh] border-b lg:border-b-0 lg:border-r border-border">
            <Editor
              language="python"
              theme="vs"
              value={code}
              onChange={(v) => setCode(v ?? '')}
              onMount={handleMount}
              loading={
                <p className="text-sm text-muted-foreground">
                  Caricamento editor…
                </p>
              }
              options={{
                fontSize: 14,
                minimap: { enabled: false },
                automaticLayout: true,
                scrollBeyondLastLine: false,
                tabSize: 4,
                insertSpaces: true,
                renderWhitespace: 'selection',
                // Monaco's context menu can render outside the dialog,
                // where the modal blocks clicks; the keyboard shortcuts
                // (and F1 for the command palette) still work.
                contextmenu: false,
              }}
            />
          </div>

          <RunPanel
            serverIp={serverIp}
            running={running}
            outcome={outcome}
            stale={outcome?.kind === 'ok' && outcome.code !== code}
            onRun={() => void run()}
          />
        </div>

        <DialogFooter className="px-6 py-4 border-t border-border">
          <TextButton type="button" onClick={() => void requestClose()}>
            Annulla
          </TextButton>
          <FilledButton
            type="button"
            disabled={!dirty}
            onClick={() => {
              onApply(code)
              onClose()
            }}
          >
            Applica
          </FilledButton>
        </DialogFooter>

        {confirmDialog}
      </DialogContent>
    </Dialog>
  )
}

export default ScriptEditorDialog

interface RunPanelProps {
  serverIp: string | undefined
  running: boolean
  outcome: Outcome | null
  stale: boolean
  onRun: () => void
}

const RunPanel: React.FC<RunPanelProps> = ({
  serverIp,
  running,
  outcome,
  stale,
  onRun,
}) => (
  <div className="flex flex-col min-h-0 bg-muted/30">
    <div className="flex items-start justify-between gap-4 px-4 py-3 border-b border-border">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Esecuzione</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          {serverIp
            ? `Sul server del gruppo (${serverIp}), con il codice dell’editor anche se non salvato. Ctrl/⌘+Invio per eseguire.`
            : 'Il gruppo della variabile non ha un server: impostalo per eseguire lo script.'}
        </p>
      </div>
      <OutlinedButton
        id="script-run-button"
        type="button"
        className="h-8 px-3 flex items-center gap-1.5 whitespace-nowrap"
        disabled={!serverIp || running}
        onClick={onRun}
      >
        <Play size={14} />
        {running ? 'Esecuzione…' : 'Esegui'}
      </OutlinedButton>
    </div>

    <div className="flex-1 min-h-0 overflow-auto px-4 py-3 flex flex-col gap-3">
      {!outcome && (
        <p className="text-sm text-muted-foreground">
          L’output dello script e il valore restituito da main() compariranno
          qui.
        </p>
      )}

      {outcome?.kind === 'error' && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <p>Esecuzione non riuscita: vedi il messaggio di errore.</p>
        </div>
      )}

      {outcome?.kind === 'ok' && (
        <RunOutcome result={outcome.result} at={outcome.at} stale={stale} />
      )}
    </div>
  </div>
)

const RunOutcome: React.FC<{
  result: PythonRunResult
  at: Date
  stale: boolean
}> = ({ result, at, stale }) => {
  const failed = result.timedOut || (result.exitCode ?? 0) !== 0

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-xs text-muted-foreground">main()</span>
        {result.hasResult ? (
          <span className="text-lg font-semibold text-foreground font-mono break-all">
            {JSON.stringify(result.result)}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">
            {failed ? 'nessun valore: errore' : 'nessun valore (None)'}
          </span>
        )}
      </div>

      {result.timedOut && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <Clock size={16} className="shrink-0 mt-0.5" />
          <p>
            Tempo massimo superato: lo script è stato interrotto. Pycron lo
            interromperebbe allo stesso modo.
          </p>
        </div>
      )}

      <OutputBlock label="Output" text={result.stdout} />
      <OutputBlock label="Errori" text={result.stderr} error />

      <p className="text-xs text-muted-foreground">
        {at.toLocaleTimeString('it-IT')} · {result.durationMs} ms
        {result.exitCode != null && ` · exit code ${result.exitCode}`}
        {result.truncated && ' · output troncato'}
        {stale && ' · codice cambiato dopo l’esecuzione: riesegui'}
      </p>
    </>
  )
}

const OutputBlock: React.FC<{
  label: string
  text: string
  error?: boolean
}> = ({ label, text, error }) =>
  text ? (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <pre
        className={`max-h-80 overflow-auto rounded-lg border px-3 py-2 text-xs font-mono whitespace-pre-wrap break-all ${
          error
            ? 'border-destructive/40 bg-destructive/10 text-destructive'
            : 'border-border bg-card text-foreground'
        }`}
      >
        {text}
      </pre>
    </div>
  ) : null
