export {
  askForCode,
  askForNewPassword,
  confirmSignUp,
  endOtherSessions,
  endSession,
  goToProvider,
  listSessions,
  objectToRecovery,
  returnFromProvider,
  setNewPassword,
  signIn,
  signInWithApp,
  signInWithCode,
  signInWithCodeInApp,
  signInWithMailedCode,
  signInWithProvider,
  signOut,
  signUp,
  type AccountWish,
  type CodeWish,
  type Credentials,
  type LinkAndPassword,
  type MailedCode,
  type NewPasswordWish,
  type OpenSession,
  type PhoneCode,
  type ProviderAnswer,
  type ProviderVisit,
  type ProviderWish,
} from './accounts.ts';
export { API } from './api.ts';
export { createClient, type Client, type ClientOptions } from './client.ts';
export {
  askForNews,
  giveConsent,
  joinNews,
  listConsents,
  openSlip,
  takeBackConsent,
  takeBackWithSlip,
  type NewConsent,
  type NewsConsent,
  type NewsWish,
  type OpenedSlip,
  type SlipWithdrawal,
  type StandingConsent,
} from './consents.ts';
export { CONTACT_LIMITS, sendContactMessage, type ContactMessage } from './contact.ts';
export {
  defineContract,
  nextPage,
  type Answer,
  type Contract,
  type Input,
  type Method,
  type Question,
  type Result,
} from './contract.ts';
export {
  confirmDataRequest,
  sendDataRequest,
  type ConfirmedRequest,
  type DataRequest,
} from './data-requests.ts';
export { ERROR_CODES, errorBody, Refusal, type ErrorBody, type ErrorCode } from './error.ts';
export {
  ACCOUNT_LIMITS,
  ACTS_AT_ONCE,
  emailAddress,
  RECOVERIES_AT_ONCE,
  REQUEST_LIMITS,
  visitOf,
} from './fields.ts';
export { getHealth, getReadiness } from './health.ts';
export { describeApi } from './openapi.ts';
export {
  askForContactCode,
  changeContact,
  changePassword,
  copyAccount,
  getAccount,
  leave,
  removeContact,
  stay,
  type AccountCopy,
  type ContactCode,
  type ContactKind,
  type ContactWish,
  type OwnAccount,
} from './own-account.ts';
export {
  changeName,
  fillInProfile,
  getProfile,
  type AboutMember,
  type OwnProfile,
  type ProfileOutcome,
  type Suspension,
} from './own-profile.ts';
export {
  addPasskey,
  askPasskey,
  beginPasskey,
  removePasskey,
  signInWithPasskey,
  type NewPasskey,
  type PasskeyAnswer,
  type PasskeyQuestion,
  type PasskeyWish,
} from './passkeys.ts';
export { aboutPerson } from './person.ts';
export {
  approveRecovery,
  dropRecovery,
  finishRecovery,
  listRecoveries,
  openRecovery,
  type ListedRecoveries,
  type RecoveriesWish,
  type RecoveryApproval,
  type RecoveryWish,
} from './recoveries.ts';
export {
  answerDataRequest,
  copyForHeirs,
  extendDataRequest,
  listDataRequests,
  openDataRequest,
  reportDeath,
  type ListedRequests,
  type OpenedRequest,
  type RequestAnswer,
  type RequestsWish,
} from './request-desk.ts';
export {
  addAuthenticator,
  confirmAuthenticator,
  finishSignIn,
  finishSignInInApp,
  removeAuthenticator,
  renewRecoveryCodes,
  type AppToAdd,
  type RecoveryCodes,
  type SecondStep,
} from './second-step.ts';
export {
  findMember,
  giveRole,
  liftSuspension,
  listActs,
  openMember,
  suspendMember,
  takeRole,
  type Acts,
  type ActsWish,
  type FoundMember,
  type MemberWish,
  type OpenedMember,
  type Opening,
  type SuspensionWish,
} from './staff.ts';
export { isSolved, solveTask, TASK_ANSWER, type Task } from './task.ts';
