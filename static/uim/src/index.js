// Runs invisibly inside Jira's Create dialog (jira:uiModifications).
// When the user leaves the Summary field, look up precedents for what they typed
// and show the top ones as the Summary field's description.
import { invoke, view } from '@forge/bridge';
import { uiModificationsApi } from '@forge/jira-bridge';

const FIELD = 'summary';
const MIN_LENGTH = 8;
let lastText = null;
let defaultDescription;
let defaultName;

// In the newer Create dialog the description hides behind an ⓘ icon, so the
// label itself announces that precedents were found.
const labelFor = (name, count) =>
  `${name} — ⚠ ${count} precedent${count === 1 ? '' : 's'} found (see ⓘ)`;

function reset(field) {
  field.setDescription(defaultDescription);
  field.setName(defaultName);
}

async function showPrecedent(field) {
  const text = String(field.getValue() ?? '').trim();
  if (defaultDescription === undefined) defaultDescription = field.getDescription?.() ?? '';
  if (defaultName === undefined) defaultName = field.getName?.() || 'Summary';
  if (text === lastText) return;
  lastText = text;

  if (text.length < MIN_LENGTH) {
    reset(field);
    return;
  }
  try {
    const context = await view.getContext();
    const { hint, count } = await invoke('precedentHintForText', {
      text,
      projectKey: context?.extension?.project?.key,
    });
    if (!hint) {
      reset(field);
      return;
    }
    field.setDescription(hint);
    field.setName(labelFor(defaultName, count));
  } catch (err) {
    console.error('Precedent hint failed', err);
  }
}

uiModificationsApi.onInit(
  ({ api }) => {
    const summary = api.getFieldById(FIELD);
    return summary ? showPrecedent(summary) : undefined;
  },
  () => [FIELD],
);

uiModificationsApi.onChange(
  ({ change }) => {
    const field = change?.current;
    return field?.getId() === FIELD ? showPrecedent(field) : undefined;
  },
  () => [FIELD],
);

uiModificationsApi.onError(({ errors }) => console.error('Precedent UIM errors', errors));
