// Forge function entry points (referenced by manifest.yml → function.handler)
export { handler as resolverHandler } from './resolvers';
export {
  actionGetPrecedent,
  actionRecordDecision,
  actionCheckStaleness,
  actionBriefIssue,
} from './actions';
export { stalenessJob } from './jobs/staleness';
export { onComment } from './services/ask';
