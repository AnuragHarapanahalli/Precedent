import { answerAsk, createAsk, getById, openAsksForIssue } from '../db/repo';
import { addMentionComment, adfToText, getChangelog, getIssueBasics, getUserName } from './atlassian';
import { isUsefulReason } from './scan-grouping';
import { resolverFromChangelog } from './infer';

/**
 * "Ask why" — just-in-time documentation.
 * Posts a question on the original declined issue, @mentioning whoever declined it
 * (or its reporter), and remembers it. The next useful reply becomes the reason,
 * so the answer is written once, by the person who knows, when someone needs it.
 */
export async function askWhy(decisionId, askedFromKey) {
  const d = await getById(decisionId);
  if (!d) throw new Error('Unknown precedent');
  const sourceKey = String(d.related_keys ?? '').split(',').filter(Boolean)[0]
    ?? (d.source_type === 'sample' || d.source_type === 'jira-wontdo' ? d.source_id : null);
  if (!sourceKey || sourceKey.startsWith('group:')) throw new Error('This precedent has no Jira issue to ask on');

  let accountId = d.owner_account_id;
  if (!accountId) {
    const who = resolverFromChangelog(await getChangelog(sourceKey).catch(() => []));
    accountId = who?.accountId ?? (await getIssueBasics(sourceKey).catch(() => null))?.fields?.reporter?.accountId ?? null;
  }

  const comment = await addMentionComment(
    sourceKey,
    accountId,
    `This idea came up again${askedFromKey ? ` in ${askedFromKey}` : ''}. Could you add a line on why it was declined? `
      + 'Reply here — Precedent will remember the reason so it is shown next time.',
  );
  await createAsk({ decisionId, sourceIssueKey: sourceKey, askedFromKey, askedAccountId: accountId, commentId: comment?.id });
  return { askedOn: sourceKey, mentioned: Boolean(accountId) };
}

/** Trigger handler for avi:jira:commented:issue — capture answers to open questions. */
export async function onComment(event) {
  const issueKey = event?.issue?.key;
  const comment = event?.comment;
  if (!issueKey || !comment) return;
  const asks = await openAsksForIssue(issueKey);
  if (!asks.length) return;
  if (asks.some((a) => a.comment_id && String(a.comment_id) === String(comment.id))) return; // our own question

  const text = adfToText(comment.body).trim();
  if (!isUsefulReason(text)) return;

  const author = { ...(comment.author ?? comment.updateAuthor ?? {}) };
  if (author.accountId && !author.displayName) {
    author.displayName = await getUserName(author.accountId).catch(() => null);
  }
  for (const decisionId of new Set(asks.map((a) => a.decision_id))) {
    await answerAsk(decisionId, {
      reason: text.length > 400 ? `${text.slice(0, 399)}…` : text,
      ownerName: author.displayName ?? null,
      ownerAccountId: author.accountId ?? null,
    });
  }
  console.log(`ask-why: captured an answer on ${issueKey}`);
}
