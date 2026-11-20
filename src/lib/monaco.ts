// Monaco for the python script editor, bundled with the app instead of
// loaded from a CDN (@monaco-editor/react's default): the console must work
// on networks without internet access.
//
// Only what the editor needs is pulled in - the core API, every editor
// feature (suggest, find, folding...) and Python highlighting - leaving out
// the TypeScript/CSS/HTML/JSON language services that make up most of
// monaco-editor's size. Python intelligence comes from py-scripts' Jedi
// (see ScriptEditorDialog), not from a language worker.
//
// Import this module only from lazily loaded code, so none of it lands in
// the main bundle.
import * as monaco from 'monaco-editor/editor/editor.api'
import 'monaco-editor/features/register.all'
import 'monaco-editor/languages/definitions/python/register'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import { loader } from '@monaco-editor/react'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })

export { monaco }
