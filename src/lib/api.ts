import type { ActionName } from "./actions";
import { MAX_FILE_BYTES } from "./case-meta";
import * as core from "./core";
import { toFa } from "./format";
import { track } from "./activity";
import { call, download, getMode, upload } from "./remote";

// What the pages import.
//
// Types, constants and the small pure helpers come straight from core.ts. Every action is sent to
// the right place: to the clinic's server when the deployment has one, or to the same code running
// against this browser's own storage in the browser-only demo.

export * from "./core";
export { DATA_CHANGED, getMode, stayAwake, type Mode } from "./remote";

type Action<A extends unknown[], R> = (...args: A) => Promise<R>;

function action<A extends unknown[], R>(name: ActionName, local: Action<A, R>): Action<A, R> {
  return async (...args: A) => ((await getMode()).server ? call<R>(name, args) : track(local(...args)));
}

export const requestOtp = action("requestOtp", core.requestOtp);
export const verifyOtp = action("verifyOtp", core.verifyOtp);
export const getCurrentUser = action("getCurrentUser", core.getCurrentUser);
export const completeProfile = action("completeProfile", core.completeProfile);
export const logout = action("logout", core.logout);
export const listDemoAccounts = action("listDemoAccounts", core.listDemoAccounts);
export const resetDemo = action("resetDemo", core.resetDemo);
export const getPerson = action("getPerson", core.getPerson);
export const listDoctors = action("listDoctors", core.listDoctors);
export const listQueue = action("listQueue", core.listQueue);
export const claimPatient = action("claimPatient", core.claimPatient);
export const confirmContact = action("confirmContact", core.confirmContact);
export const listMyPatients = action("listMyPatients", core.listMyPatients);
export const getPatient = action("getPatient", core.getPatient);
export const getToothMarks = action("getToothMarks", core.getToothMarks);
export const listCases = action("listCases", core.listCases);
export const createCase = action("createCase", core.createCase);
export const setCaseTeam = action("setCaseTeam", core.setCaseTeam);
export const saveDiagnosis = action("saveDiagnosis", core.saveDiagnosis);
export const setCaseClosed = action("setCaseClosed", core.setCaseClosed);
export const getAvailableSlots = action("getAvailableSlots", core.getAvailableSlots);
export const bookAppointment = action("bookAppointment", core.bookAppointment);
export const rescheduleAppointment = action("rescheduleAppointment", core.rescheduleAppointment);
export const getRescheduleSlots = action("getRescheduleSlots", core.getRescheduleSlots);
export const getDoctorCalendar = action("getDoctorCalendar", core.getDoctorCalendar);
export const getRescheduleCalendar = action("getRescheduleCalendar", core.getRescheduleCalendar);
export const cancelAppointment = action("cancelAppointment", core.cancelAppointment);
export const joinCall = action("joinCall", core.joinCall);
export const getCall = action("getCall", core.getCall);
export const listAppointments = action("listAppointments", core.listAppointments);
export const listMyAppointments = action("listMyAppointments", core.listMyAppointments);
export const listFiles = action("listFiles", core.listFiles);
export const deleteFile = action("deleteFile", core.deleteFile);
export const updateFileDetails = action("updateFileDetails", core.updateFileDetails);
export const listPayments = action("listPayments", core.listPayments);
export const addPayment = action("addPayment", core.addPayment);
export const removePayment = action("removePayment", core.removePayment);
export const listDoctorPatients = action("listDoctorPatients", core.listDoctorPatients);
export const listDoctorAppointments = action("listDoctorAppointments", core.listDoctorAppointments);
export const completeAppointment = action("completeAppointment", core.completeAppointment);
export const setMyHours = action("setMyHours", core.setMyHours);
export const listReferrals = action("listReferrals", core.listReferrals);
export const listInvitations = action("listInvitations", core.listInvitations);
export const createReferral = action("createReferral", core.createReferral);
export const replyReferral = action("replyReferral", core.replyReferral);
export const listPlans = action("listPlans", core.listPlans);
export const addPlanItem = action("addPlanItem", core.addPlanItem);
export const removePlanItem = action("removePlanItem", core.removePlanItem);
export const setPlanItemStatus = action("setPlanItemStatus", core.setPlanItemStatus);
export const setPlanSummary = action("setPlanSummary", core.setPlanSummary);
export const submitPlan = action("submitPlan", core.submitPlan);
export const listTreatments = action("listTreatments", core.listTreatments);
export const setTreatment = action("setTreatment", core.setTreatment);
export const addTreatment = action("addTreatment", core.addTreatment);
export const removeTreatment = action("removeTreatment", core.removeTreatment);
export const listUsers = action("listUsers", core.listUsers);
export const createUser = action("createUser", core.createUser);
export const updateUser = action("updateUser", core.updateUser);
export const setUserActive = action("setUserActive", core.setUserActive);
export const listAllPatients = action("listAllPatients", core.listAllPatients);
export const assignConsultant = action("assignConsultant", core.assignConsultant);
export const getOverview = action("getOverview", core.getOverview);
export const listActivity = action("listActivity", core.listActivity);
export const getClinicInfo = action("getClinicInfo", core.getClinicInfo);
export const setClinicInfo = action("setClinicInfo", core.setClinicInfo);
export const listThreads = action("listThreads", core.listThreads);
export const countUnread = action("countUnread", core.countUnread);
export const getThread = action("getThread", core.getThread);
export const markThreadRead = action("markThreadRead", core.markThreadRead);
export const listNotices = action("listNotices", core.listNotices);
export const countUnreadNotices = action("countUnreadNotices", core.countUnreadNotices);
export const markNoticesRead = action("markNoticesRead", core.markNoticesRead);
export const listTimeline = action("listTimeline", core.listTimeline);

/* ---- actions that carry a file: on the server the contents go up first, then the action names the upload ---- */

export const uploadFile: typeof core.uploadFile = async (patientId, file, details) => {
  if (!(await getMode()).server) return core.uploadFile(patientId, file, details);
  checkSize(file);
  return call("uploadFile" satisfies ActionName, [patientId, await upload(file as File), details]);
};

export const sendMessage: typeof core.sendMessage = async (patientId, peer, input) => {
  if (!(await getMode()).server) return core.sendMessage(patientId, peer, input);
  if (input.file) checkSize(input.file);
  return call("sendMessage" satisfies ActionName, [patientId, peer, { text: input.text, file: input.file ? await upload(input.file as File) : null }]);
};

export const getFileBlob: typeof core.getFileBlob = async (fileId) => ((await getMode()).server ? download(fileId) : core.getFileBlob(fileId));

/** Refuse a file that the server would refuse anyway, before sending any of it. */
function checkSize(file: core.FileLike) {
  if (file.size > MAX_FILE_BYTES) throw new core.ApiError(`حجم «${file.name}» بیشتر از ${toFa(MAX_FILE_BYTES / 1024 / 1024)} مگابایت است.`);
  if (file.size === 0) throw new core.ApiError(`فایل «${file.name}» خالی است.`);
}
