// Servers are named by IP here, not by their Coolify uuid: a group carries
// the IP of the server it runs on, and a deploy has to join the two to know
// which servers relay it.
export interface ServerTreeRelation {
  id: number
  serverIp: string
  childrenServerIps: string[]
}

export interface ServerTreeRelationRequest {
  serverIp: string
  childrenServerIps: string[]
}

export interface StationTag {
  id: number
  name: string
}

export interface StationTagStationRef {
  id: number
  name: string | null
}

export interface StationTagDetailed {
  id: number
  name: string
  stations: StationTagStationRef[]
}

export interface StationPhotoRef {
  id: number
  contentType: string | null
}

export interface StationPhoto {
  id: number
  stationId: number
  contentType: string | null
  data: string
  updatedAt: string
}

export interface Station {
  id: number
  stationId: number
  enabled: boolean | null
  name: string | null
  address: string | null
  city: string | null
  tel: string | null
  maintenanceMode: string | null
  ordPrint: number | null
  smsServer: string | null
  vpnTunnel: string | null
  photo: StationPhotoRef | null
  tags: StationTag[]
  // Sent back on an update, which is refused (409) if someone saved the
  // station since. Station photo uploads don't change it.
  version: number
  createdAt: string
  updatedAt: string
}

export interface CreateStationRequest {
  stationId: number
  enabled?: boolean
  name?: string
  address?: string
  city?: string
  tel?: string
  maintenanceMode?: string
  ordPrint?: number
  smsServer?: string
  vpnTunnel?: string
  tagIds?: number[]
}

// version is the station's version as loaded: the update is refused with a
// 409 (see VersionConflicts) if the station was saved since.
export interface UpdateStationRequest {
  version?: number
  enabled?: boolean
  name?: string
  address?: string
  city?: string
  tel?: string
  maintenanceMode?: string
  ordPrint?: number
  smsServer?: string
  vpnTunnel?: string
  tagIds?: number[]
}

// Both fields are optional: an omitted stationId auto-assigns the next
// available business ID, an omitted name keeps the source station's name.
// Groups, variables and their sub-records are always copied verbatim.
export interface CloneStationRequest {
  stationId?: number
  name?: string
}

export interface NextStationId {
  stationId: number
}

export interface NextGroupId {
  groupId: number
}

export interface UpdateStationPhotoRequest {
  contentType: string
  data: string
}

export interface GroupTag {
  id: number
  name: string
}

export interface GroupTagGroupRef {
  id: number
  name: string | null
}

export interface GroupTagDetailed {
  id: number
  name: string
  groups: GroupTagGroupRef[]
}

export interface Group {
  id: number
  groupId: number
  stationId: number | null
  name: string | null
  enabled: boolean | null
  unitId: number | null
  ordPrint: number | null
  lat: number | null
  long: number | null
  webcamUrl: string | null
  driveDocUrl: string | null
  drivePhotoUrl: string | null
  tel: string | null
  serverIp: string | null
  ipAddress: string | null
  portNumber: number | null
  connectionTimeout: number | null
  transactionTimeout: number | null
  protocol: string
  networkType: string
  unitIdModBusSlave: number | null
  tags: GroupTag[]
  // Sent back on an update, which is refused (409) if someone saved the
  // group since.
  version: number
  createdAt: string
  updatedAt: string
}

export interface CreateGroupRequest {
  groupId: number
  stationId?: number | null
  name?: string
  enabled?: boolean
  unitId?: number
  ordPrint?: number
  lat?: number
  long?: number
  webcamUrl?: string
  driveDocUrl?: string
  drivePhotoUrl?: string
  tel?: string
  serverIp?: string
  ipAddress?: string
  portNumber?: number
  connectionTimeout?: number
  transactionTimeout?: number
  protocol: string
  networkType: string
  unitIdModBusSlave?: number
  tagIds?: number[]
}

export interface VariableHistory {
  variableId: number
  enabled: boolean | null
  triggerType: string | null
  aggregationPolicy: string | null
  intervalNumber: number | null
  intervalText: string | null
  nLogsMax: number | null
}

export interface VariableMemoryMap {
  variableId: number
  funcType: string | null
  funcTypeWrite: string | null
  memAddress: number | null
  memQuantity: number | null
  bitId: number | null
  page: number | null
  tariff: number | null
  varType: string | null
  channelMx3: string | null
  chunkGrouping: number | null
}

export interface VariableImageAuth {
  type: string | null
  user: string | null
  password: string | null
}

export interface VariableImage {
  variableId: number
  snapshotPath: string | null
  goToPresetPath: string | null
  snapshotDelay: number | null
  auth: VariableImageAuth | null
}

// One presentation entry, stored and deployed as free-form JSON: each type
// (TEXT_STATUS, UP_DOWN_SLIDE, DUAL_COMMAND…) carries its own keys, some
// nested and some spelled like "back-color". See
// pages/variables/components/presentationTypes.ts for the known shapes.
export type VariablePresentation = { type?: string | null } & Record<
  string,
  unknown
>

// Nested partial merges onto a Variable's 1:1 sub-records. Omitted/null
// fields are left unchanged server-side; omit the whole object to leave the
// sub-record untouched. Used by CreateVariableRequest / UpdateVariableRequest.
export type VariableHistoryInput = Partial<Omit<VariableHistory, 'variableId'>>
export type VariableMemoryMapInput = Partial<
  Omit<VariableMemoryMap, 'variableId'>
>
export interface VariableImageInput {
  snapshotPath?: string | null
  goToPresetPath?: string | null
  snapshotDelay?: number | null
  // Replaced wholesale when present; type (when set) must be V2_DIGEST_AUTH.
  auth?: VariableImageAuth | null
}

export interface Variable {
  id: number
  variableId: number
  groupId: number | null
  name: string | null
  classType: string | null
  tags: string[]
  ordPrint: number | null
  graphGroup: string | null
  measureUnit: string | null
  format: string | null
  minValue: number | null
  maxValue: number | null
  exponent: number | null
  k: number | null
  cumul: boolean | null
  enableLogs: boolean | null
  preview: boolean | null
  hidden: boolean | null
  driver: string | null
  isFastUpdate: boolean | null
  history: VariableHistory | null
  memoryMap: VariableMemoryMap | null
  image: VariableImage | null
  presentations: VariablePresentation[]
  note: string | null
  writeAuthorizationLevel: number | null
  // Source of a python-driver variable's main(), as plain text.
  script: string | null
  // Sent back on an update, which is refused (409) if someone saved the
  // variable since.
  version: number
  createdAt: string
  updatedAt: string
}

// What py-scripts' Sandbox answers for a script run from the editor, on
// the server of the variable's group (see runGroupPython).
export interface PythonRunResult {
  stdout: string
  stderr: string
  // main()'s return value, when it returned (hasResult).
  result: unknown
  hasResult: boolean
  exitCode: number | null
  timedOut: boolean
  // Output past the Sandbox's limit was dropped.
  truncated: boolean
  durationMs: number
}

export interface PythonCompletion {
  label: string
  insertText: string
  // Jedi's type: module, class, function, instance, keyword, statement,
  // param, path, property.
  kind: string
}

export interface PaginatedVariables {
  data: Variable[]
  total: number
}

// classType / search / tag filtering happens client-side (see VariablesPage);
// the server call only scopes by station or group.
export interface ListVariablesParams {
  groupId?: number
  stationId?: number
  page?: number
  pageSize?: number
}

// variableId is optional: when omitted the server auto-assigns the next one.
export interface CreateVariableRequest {
  variableId?: number
  groupId?: number | null
  name?: string | null
  classType?: string | null
  tags?: string[]
  ordPrint?: number | null
  graphGroup?: string | null
  measureUnit?: string | null
  format?: string | null
  minValue?: number | null
  maxValue?: number | null
  exponent?: number | null
  k?: number | null
  cumul?: boolean | null
  enableLogs?: boolean | null
  preview?: boolean | null
  hidden?: boolean | null
  driver?: string | null
  isFastUpdate?: boolean | null
  presentations?: VariablePresentation[]
  note?: string | null
  writeAuthorizationLevel?: number | null
  script?: string | null
  history?: VariableHistoryInput | null
  memoryMap?: VariableMemoryMapInput | null
  image?: VariableImageInput | null
}

// All fields optional: omitted/null fields are left unchanged server-side.
// version is the variable's version as loaded: the update is refused with a
// 409 (see VersionConflicts) if the variable was saved since.
export type UpdateVariableRequest = Omit<
  CreateVariableRequest,
  'variableId'
> & {
  version?: number
}

export interface VariableBatchRequest {
  create: CreateVariableRequest[]
  update: (UpdateVariableRequest & { id: number })[]
  delete: number[]
}

export interface VariableBatchResult {
  created: Variable[]
  updated: Variable[]
  deleted: number[]
}

// "not_deployed" - never deployed ("Non distribuito"); "pending" - deployed
// at least once but changed since; "deployed" - deployed and unchanged.
export type DeploymentStatusValue = 'not_deployed' | 'pending' | 'deployed'

// A user id resolved to a display name/avatar by console-api (which looks
// it up against goauth-gate). Best-effort: wherever one appears it is null
// if that lookup failed - a display nicety, not guaranteed to be present.
export interface ConsoleUser {
  id: number
  username: string
  name: string
  avatar: string
}

export interface StationDeploymentStatus {
  // The station's internal id (matches Station.id, not Station.stationId).
  stationId: number
  status: DeploymentStatusValue
  pending: boolean
  // Servers that may still hold the station's files from its last deploy:
  // a station with no groups left still has something to deploy while it
  // lists any.
  deployedServerIps: string[]
  lastDeployedAt: string | null
  lastDeployedByUserId: number | null
  // null whenever lastDeployedByUserId is, or the lookup failed.
  lastDeployedBy: ConsoleUser | null
  // The newest change set the last deploy shipped; null if the station has
  // not been deployed since the change log was introduced.
  deployedThroughChangeSetId: number | null
  // When past deployedThroughChangeSetId: the newest change set as of which
  // a discard brought the station back to its last deploy. The change sets
  // in between were undone and never went live.
  discardedThroughChangeSetId: number | null
  // null only if console-api could not work it out.
  pendingChanges: PendingChangesSummary | null
}

// The change sets a station has not deployed yet: how many, the newest's
// time, and who made them (users: the ones that could be resolved). A
// station changed only before the change log existed is pending with none.
export interface PendingChangesSummary {
  changeSets: number
  lastChangedAt: string | null
  userIds: number[]
  users: ConsoleUser[]
}

export type ChangeEntityType = 'variable' | 'group' | 'station'
export type ChangeOp = 'create' | 'update' | 'delete'

// A change to one variable, group or station. businessId and name identify
// it (variableId, groupId or stationId) as of the change. before / after
// carry only changedFields, keyed like the entity's payloads with
// sub-records flattened ("history.enabled", "image.auth.user"); tags come
// as [{ id, name }] on groups and stations, the photo as
// "photo.contentType" / "photo.sha256". before is null on a create, after
// on a delete. The group / station ids are internal: where the entity was
// before and after.
export interface EntityChange {
  entityType: ChangeEntityType
  entityId: number
  businessId: number
  name: string | null
  op: ChangeOp
  changedFields: string[]
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  groupIdBefore: number | null
  groupIdAfter: number | null
  stationIdBefore: number | null
  stationIdAfter: number | null
}

export interface ChangeEntry extends EntityChange {
  id: number
}

// One save in the change log; kind names the operation ("batch",
// "group_transfer", ...).
export interface ChangeSet {
  id: number
  createdAt: string
  kind: string
  userId: number
  user: ConsoleUser | null
  entries: ChangeEntry[]
}

// One page, newest first, of every change set that touched a station,
// deployed or not, each with only its entries touching the station; the
// ones up to its deployedThroughChangeSetId are deployed. hasMore: older
// ones are left - ask for the page before the last id listed.
export interface StationChanges {
  stationId: number
  changeSets: ChangeSet[]
  hasMore: boolean
}

// One page, newest first, of the whole change log as filtered (see
// ChangesQuery). hasMore: older ones are left - ask for the page before the
// last id listed.
export interface ChangesPage {
  changeSets: ChangeSet[]
  hasMore: boolean
}

// Filters for the whole change log, all optional. stationId (internal id)
// and entityType also narrow each change set's entries to the matching
// ones; userId, from and to (ISO times, to exclusive) pick whole sets.
export interface ChangesQuery {
  userId?: number
  stationId?: number
  entityType?: ChangeEntityType
  from?: string
  to?: string
  before?: number
  limit?: number
}

// A station change entries can be on, by internal id: every station, plus
// the ones deleted since the change log began (with their business id and
// name as of the deletion).
export interface ChangeLogStation {
  id: number
  stationId: number
  name: string | null
  deleted: boolean
}

// What the change log can be filtered by: everyone who made a change
// (users: the ones the auth service could resolve) and every station.
export interface ChangeFilters {
  userIds: number[]
  users: ConsoleUser[]
  stations: ChangeLogStation[]
}

// One entity's net change since the station's last deploy. op is from the
// station's point of view: "create" for an entity on it now but not when
// deployed (created, or moved from stationIdBefore), "delete" the other
// way round (deleted, or moved to stationIdAfter). A variable that came or
// went with its whole group is covered by the group's change.
export interface PendingEntityChange extends EntityChange {
  lastChangedAt: string
  userIds: number[]
  users: ConsoleUser[]
}

// What deploying a station would change: the station, then its groups by
// groupId, then its variables by variableId. complete is false (and
// changes empty) while what it last deployed is not known.
export interface StationPendingDiff {
  stationId: number
  deployedThroughChangeSetId: number | null
  complete: boolean
  changes: PendingEntityChange[]
}

export interface GroupDeploymentStatus {
  // The group's internal id (matches Group.id, not Group.groupId).
  groupId: number
  pending: boolean
}

// A deleted station whose last deploy left config files on serverIps.
// Deploying its id clears them off. id is internal, stationId the business
// id.
export interface DeletedStationDeployment {
  id: number
  stationId: number
  name: string | null
  deletedAt: string
  serverIps: string[]
}

// Every station and group is included, even ones with no deployment status
// row yet (reported as "not_deployed" / pending: false). deletedStations
// are the deleted stations whose files may still be on some server.
export interface DeploymentStatuses {
  stations: StationDeploymentStatus[]
  groups: GroupDeploymentStatus[]
  deletedStations: DeletedStationDeployment[]
}

// One config file rendered by a deploy: `content` is the exact body to
// write as `fileName` in `serverIp`'s config folder. stationId is the
// station's business id — the one the file name carries — unlike the
// internal ids the deployment-status DTOs use.
export interface DeployConfigFile {
  fileName: string
  serverIp: string
  stationId: number
  content: string
}

// A group the deploy could not place on a server. One issue fails the whole
// deploy: no file is rendered and no status changes. `id` and `stationId`
// are internal ids, `groupId` is the business one.
export interface DeployConfigIssue {
  id: number
  groupId: number
  stationId: number
  serverIp: string | null
  reason: string
}

// Where a server is in a deploy. Every server is pinged before any is
// written to: "unreachable" means nothing was written anywhere,
// "sync_failed" that the stations on that server stay pending.
export type DeployServerState =
  | 'waiting'
  | 'pinging'
  | 'reachable'
  | 'unreachable'
  | 'syncing'
  | 'synced'
  | 'sync_failed'

// One server a deploy calls. stationIds are the business ids whose files it
// replaces there and fileNames the files it writes — empty when the deploy
// only clears a station that has since moved off the server. `error` is set
// on the two failed states.
export interface DeployServer {
  serverIp: string
  stationIds: number[]
  fileNames: string[]
  state: DeployServerState
  error: string | null
}

// `error` is set whenever the deploy did not fully succeed; `statuses` then
// lists only the stations that were deployed anyway.
export interface DeployStationsResponse {
  error?: string
  statuses: StationDeploymentStatus[]
  files: DeployConfigFile[]
  servers: DeployServer[]
}

// One successful deploy's config, kept to revert to: the central server's
// file, which carries the whole station. deployedStationId is the business
// id in the file, which may differ from the station's current one.
// revertedFromId is the version the deploy restored, when it followed a
// revert. live marks the newest version: what the last successful deploy
// wrote. Two versions with the same sha256 are the same config.
export interface ConfigVersion {
  id: number
  deployedStationId: number
  deployedAt: string
  deployedByUserId: number
  deployedBy: ConsoleUser | null
  throughChangeSetId: number
  revertedFromId: number | null
  live: boolean
  fileName: string
  sha256: string
  groupCount: number
  variableCount: number
}

// A station's config versions, newest first (the last 100 deploys).
// stationId is the internal id.
export interface ConfigVersions {
  stationId: number
  versions: ConfigVersion[]
}

// The station has changes not yet deployed, which the revert discards.
export interface RevertPendingChangesWarning extends PendingChangesSummary {
  code: 'pending_changes'
  message: string
}

// The version relayed a group through a different chain than the server
// tree does now. The tree is kept: the deploy follows treeChain.
export interface RevertServerTreeMismatchWarning {
  code: 'server_tree_mismatch'
  message: string
  groupId: number
  groupName: string | null
  serverIp: string
  fileChain: string[]
  treeChain: string[]
}

export type RevertWarning =
  RevertPendingChangesWarning | RevertServerTreeMismatchWarning

// What reverting to a version would do: the warnings it needs confirmed,
// and every change, from the station as stored now (before) to the
// version (after). Entities it would create carry ids that exist only in
// this preview; a variable created in a new group points at that group's.
export interface RevertPreview {
  stationId: number
  versionId: number
  warnings: RevertWarning[]
  changes: EntityChange[]
}

export interface RevertCounts {
  created: number
  updated: number
  deleted: number
}

export interface RevertChanges {
  station: RevertCounts
  groups: RevertCounts
  variables: RevertCounts
}

// What discarding a station's pending changes did. remaining: how many
// entities still differ from the last deploy (0 once it is back to it),
// such as a tag renamed for every station.
export interface DiscardStationResult {
  changes: RevertChanges
  remaining: number
  status: StationDeploymentStatus
}

// version is the group's version as loaded: the update is refused with a
// 409 (see VersionConflicts) if the group was saved since.
export interface UpdateGroupRequest {
  version?: number
  stationId?: number | null
  name?: string
  enabled?: boolean
  unitId?: number
  ordPrint?: number
  lat?: number
  long?: number
  webcamUrl?: string
  driveDocUrl?: string
  drivePhotoUrl?: string
  tel?: string
  serverIp?: string
  ipAddress?: string
  portNumber?: number
  connectionTimeout?: number
  transactionTimeout?: number
  protocol?: string
  networkType?: string
  unitIdModBusSlave?: number
  tagIds?: number[]
}

// One entity an update was refused over: it is at currentVersion rather
// than the expectedVersion sent, or deleted (currentVersion 0). changedAt /
// changedBy are its newest change, when the change log has one.
export interface VersionConflict {
  id: number
  expectedVersion: number
  currentVersion: number
  deleted: boolean
  changedAt: string | null
  changedByUserId: number | null
  changedBy: ConsoleUser | null
}

// The 409 body of a refused update. Nothing in the request was written.
export interface VersionConflicts {
  error: string
  entityType: 'variable' | 'group' | 'station'
  conflicts: VersionConflict[]
}
