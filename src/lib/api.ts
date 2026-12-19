import type { ActionName } from "./actions";
import { MAX_FILE_BYTES } from "./case-meta";
import type * as core from "./core";
import { toFa } from "./format";
import { track } from "./activity";
import { call, download, getMode, upload } from "./remote";
import { ApiError } from "./shared";

// What the pages import.
//
// Types come from core.ts, and the few constants and helpers the pages use from shared.ts. Every
// action is sent to the right place: to the clinic's server when the deployment has one, or to the
// same code running against this browser's own storage in the browser-only demo. That code
// (core.ts) is only downloaded when the demo needs it.

export type * from "./core";
export * from "./shared";
export { DATA_CHANGED, getMode, stayAwake, type Mode } from "./remote";

type Core = typeof core;
const loadCore = () => import("./core");

function action<K extends ActionName & keyof Core>(name: K): Core[K] {
  const run = async (...args: unknown[]) => {
    if ((await getMode()).server) return call(name, args);
    const local = (await loadCore())[name] as (...a: unknown[]) => Promise<unknown>;
    return track(local(...args));
  };
  return run as unknown as Core[K];
}

export const requestOtp = action("requestOtp");
export const verifyOtp = action("verifyOtp");
export const getCurrentUser = action("getCurrentUser");
export const completeProfile = action("completeProfile");
export const logout = action("logout");
export const listDemoAccounts = action("listDemoAccounts");
export const resetDemo = action("resetDemo");
export const getPerson = action("getPerson");
export const listDoctors = action("listDoctors");
export const listQueue = action("listQueue");
export const claimPatient = action("claimPatient");
export const confirmContact = action("confirmContact");
export const listMyPatients = action("listMyPatients");
export const getPatient = action("getPatient");
export const getToothMarks = action("getToothMarks");
export const listCases = action("listCases");
export const createCase = action("createCase");
export const setCaseTeam = action("setCaseTeam");
export const saveDiagnosis = action("saveDiagnosis");
export const setCaseClosed = action("setCaseClosed");
export const getAvailableSlots = action("getAvailableSlots");
export const bookAppointment = action("bookAppointment");
export const rescheduleAppointment = action("rescheduleAppointment");
export const getRescheduleSlots = action("getRescheduleSlots");
export const getDoctorCalendar = action("getDoctorCalendar");
export const getRescheduleCalendar = action("getRescheduleCalendar");
export const cancelAppointment = action("cancelAppointment");
export const joinCall = action("joinCall");
export const getCall = action("getCall");
export const listAppointments = action("listAppointments");
export const listMyAppointments = action("listMyAppointments");
export const listFiles = action("listFiles");
export const deleteFile = action("deleteFile");
export const updateFileDetails = action("updateFileDetails");
export const listPayments = action("listPayments");
export const addPayment = action("addPayment");
export const removePayment = action("removePayment");
export const listDoctorPatients = action("listDoctorPatients");
export const listDoctorAppointments = action("listDoctorAppointments");
export const completeAppointment = action("completeAppointment");
export const setMyHours = action("setMyHours");
export const listReferrals = action("listReferrals");
export const listInvitations = action("listInvitations");
export const createReferral = action("createReferral");
export const replyReferral = action("replyReferral");
export const listPlans = action("listPlans");
export const addPlanItem = action("addPlanItem");
export const removePlanItem = action("removePlanItem");
export const setPlanItemStatus = action("setPlanItemStatus");
export const setPlanSummary = action("setPlanSummary");
export const submitPlan = action("submitPlan");
export const listTreatments = action("listTreatments");
export const setTreatment = action("setTreatment");
export const addTreatment = action("addTreatment");
export const removeTreatment = action("removeTreatment");
export const listUsers = action("listUsers");
export const createUser = action("createUser");
export const updateUser = action("updateUser");
export const setUserActive = action("setUserActive");
export const listAllPatients = action("listAllPatients");
export const assignConsultant = action("assignConsultant");
export const getOverview = action("getOverview");
export const listActivity = action("listActivity");
export const getClinicInfo = action("getClinicInfo");
export const setClinicInfo = action("setClinicInfo");
export const setVideoCalls = action("setVideoCalls");
export const listThreads = action("listThreads");
export const countUnread = action("countUnread");
export const getThread = action("getThread");
export const markThreadRead = action("markThreadRead");
export const listNotices = action("listNotices");
export const countUnreadNotices = action("countUnreadNotices");
export const markNoticesRead = action("markNoticesRead");
export const listTimeline = action("listTimeline");
export const listSurveys = action("listSurveys");
export const answerSurvey = action("answerSurvey");
export const markTourSeen = action("markTourSeen");
export const listSms = action("listSms");
export const getSmsSetup = action("getSmsSetup");

/* ---- actions that carry a file: on the server the contents go up first, then the action names the upload ---- */

export const uploadFile: Core["uploadFile"] = async (patientId, file, details) => {
  if (!(await getMode()).server) return (await loadCore()).uploadFile(patientId, file, details);
  checkSize(file);
  return call("uploadFile" satisfies ActionName, [patientId, await upload(file as File), details]);
};

export const sendMessage: Core["sendMessage"] = async (patientId, peer, input) => {
  if (!(await getMode()).server) return (await loadCore()).sendMessage(patientId, peer, input);
  if (input.file) checkSize(input.file);
  return call("sendMessage" satisfies ActionName, [patientId, peer, { text: input.text, file: input.file ? await upload(input.file as File) : null }]);
};

export const getFileBlob: Core["getFileBlob"] = async (fileId) => ((await getMode()).server ? download(fileId) : (await loadCore()).getFileBlob(fileId));

/** Refuse a file that the server would refuse anyway, before sending any of it. */
function checkSize(file: core.FileLike) {
  if (file.size > MAX_FILE_BYTES) throw new ApiError(`حجم «${file.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
  if (file.size === 0) throw new ApiError(`فایل «${file.name}» خالی است.`);
}
