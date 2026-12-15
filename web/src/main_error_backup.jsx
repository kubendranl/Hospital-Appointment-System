import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const API_URL = "http://127.0.0.1:8000";

// Shared validation helpers used by every account form in this frontend.
function normalizePhone(value) {
  return value.replace(/\D/g, "").slice(0, 10);
}

function isValidPhone(value) {
  return /^[0-9]{10}$/.test(value);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

const roles = [
  { name: "Admin", icon: "⚙️", desc: "Manage doctors, patients, staff and departments." },
  { name: "Doctor", icon: "🩺", desc: "Manage appointments, availability and consultations." },
  { name: "Receptionist", icon: "🧑‍💼", desc: "Register patients, book appointments and check in." },
  { name: "Patient", icon: "🏥", desc: "Find doctors, book appointments and view your records." }
];

const roleMenus = {
  Admin: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Hospital administration overview." },
    { key: "users", title: "User Management", icon: "👥", desc: "Manage doctor, receptionist and patient accounts." },
    { key: "doctors", title: "Doctors", icon: "🩺", desc: "Manage doctor accounts and details." },
    { key: "patients", title: "Patients", icon: "👥", desc: "View and manage registered patients." },
    { key: "receptionists", title: "Receptionists", icon: "🧑‍💼", desc: "Manage reception staff accounts." },
    { key: "departments", title: "Departments", icon: "🏥", desc: "Manage hospital departments." },
    { key: "appointments", title: "Appointments", icon: "📅", desc: "View and manage hospital appointments." },
    { key: "schedules", title: "Doctor Schedules", icon: "🕒", desc: "Manage doctors’ weekly working hours." },
    { key: "leaves", title: "Leave Requests", icon: "🗓️", desc: "Review staff leave requests." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your administrator account." }
  ],
  Doctor: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Doctor workspace overview." },
    { key: "appointments", title: "My Appointments", icon: "📅", desc: "View your assigned appointments." },
    { key: "availability", title: "My Availability", icon: "🕒", desc: "Manage your available time slots." },
    { key: "history", title: "Patient History", icon: "📋", desc: "View authorized patient records." },
    { key: "consultations", title: "Consultations", icon: "🩺", desc: "Record consultation details." },
    { key: "leaves", title: "Apply Leave", icon: "🗓️", desc: "Submit a leave request." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your doctor account." }
  ],
  Receptionist: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Reception workspace overview." },
    { key: "register", title: "Register Patient", icon: "➕", desc: "Register a new patient." },
    { key: "patients", title: "Patient Search", icon: "🔎", desc: "Find registered patients." },
    { key: "booking", title: "Book Appointment", icon: "📅", desc: "Book an appointment for a patient." },
    { key: "appointments", title: "Appointments", icon: "🗓️", desc: "View appointment bookings." },
    { key: "checkin", title: "Patient Check-in", icon: "✅", desc: "Check in patients for appointments." },
    { key: "history", title: "Patient History", icon: "📋", desc: "View permitted patient history." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your receptionist account." }
  ],
  Patient: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Patient portal overview." },
    { key: "booking", title: "Book Appointment", icon: "📅", desc: "Find doctors and book an appointment." },
    { key: "appointments", title: "My Appointments", icon: "🗓️", desc: "View and manage your appointments." },
    { key: "history", title: "Medical History", icon: "📋", desc: "View your medical records." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your personal account details." }
  ]
};

const sectionDescriptions = {
  patients: "Patient records will be loaded from PostgreSQL after the patient management API is implemented.",
  receptionists: "Receptionist account management will be connected to the backend API next.",
  departments: "Department records will be loaded from PostgreSQL after the department API is implemented.",
  appointments: "Appointment records will be loaded from the database after the appointment API is implemented.",
  leaves: "Leave requests will be loaded from the database after the leave management API is implemented.",
  availability: "Your doctor schedule and available time slots will be connected to the backend next.",
  history: "Only medical records that the signed-in user is authorized to access will be displayed here.",
  consultations: "Create and update consultation records for your assigned appointments.",
  register: "Patient registration for reception staff will be connected to the backend next.",
  booking: "Doctor search and live appointment slot booking will be connected to the backend next.",
  checkin: "Patient check-in and OP number workflow will be connected to the backend next."
};

function App() {
  // Apply autofill prevention across every form and input in the CarePoint app.
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;

    const disableAutofill = () => {
      root.querySelectorAll("form").forEach(form => {
        form.setAttribute("autocomplete", "off");
      });

      root.querySelectorAll("input").forEach((input, index) => {
        const type = (input.getAttribute("type") || "text").toLowerCase();
        input.setAttribute(
          "autocomplete",
          type === "password" ? "new-password" : "off"
        );
        if (!input.getAttribute("name")) {
          input.setAttribute("name", `carepoint-field-${index}`);
        }
      });
    };

    disableAutofill();
    const observer = new MutationObserver(disableAutofill);
    observer.observe(root, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);
  const [selectedRole, setSelectedRole] = useState(null);
  const [isRegister, setIsRegister] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const token = localStorage.getItem("access_token");
      const user = JSON.parse(localStorage.getItem("user") || "null");
      if (token && user && roleMenus[user.role]) return user;
    } catch {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
    }
    return null;
  });

  // Doctor management state (Admin only)
  const [doctors, setDoctors] = useState([]);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorMessage, setDoctorMessage] = useState("");
  const [doctorError, setDoctorError] = useState("");
  const [editingDoctorId, setEditingDoctorId] = useState(null);
  const [doctorForm, setDoctorForm] = useState({
    name: "", email: "", password: "", phone: "", department_id: ""
  });

  // Admin user management state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userLoading, setUserLoading] = useState(false);
  const [userMessage, setUserMessage] = useState("");
  const [userError, setUserError] = useState("");

  // Admin receptionist management state
  const [receptionists, setReceptionists] = useState([]);
  const [receptionistSearch, setReceptionistSearch] = useState("");
  const [receptionistLoading, setReceptionistLoading] = useState(false);
  const [receptionistMessage, setReceptionistMessage] = useState("");
  const [receptionistError, setReceptionistError] = useState("");
  const [editingReceptionistId, setEditingReceptionistId] = useState(null);
  const [receptionistForm, setReceptionistForm] = useState({
    name: "", email: "", password: "", phone: "",
    employee_code: "", joining_date: ""
  });

  // Admin patient management state
  const [patients, setPatients] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardSummaryLoading, setDashboardSummaryLoading] = useState(false);
  const [dashboardSummaryError, setDashboardSummaryError] = useState("");
  const [doctorDashboardSummary, setDoctorDashboardSummary] = useState(null);
  const [doctorDashboardLoading, setDoctorDashboardLoading] = useState(false);
  const [doctorDashboardError, setDoctorDashboardError] = useState("");
  const [receptionDashboardSummary, setReceptionDashboardSummary] = useState(null);
  const [receptionDashboardLoading, setReceptionDashboardLoading] = useState(false);
  const [receptionDashboardError, setReceptionDashboardError] = useState("");

  // Receptionist patient registration and search
  const [receptionPatients, setReceptionPatients] = useState([]);
  const [receptionPatientSearch, setReceptionPatientSearch] = useState("");
  const [receptionPatientLoading, setReceptionPatientLoading] = useState(false);
  const [receptionPatientSaving, setReceptionPatientSaving] = useState(false);
  const [receptionPatientError, setReceptionPatientError] = useState("");
  const [receptionPatientMessage, setReceptionPatientMessage] = useState("");
  const [receptionPatientForm, setReceptionPatientForm] = useState({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
  const [receptionPatientEditing, setReceptionPatientEditing] = useState(null);
  const [receptionPatientEditForm, setReceptionPatientEditForm] = useState({ name: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
  const [receptionPatientDetail, setReceptionPatientDetail] = useState(null);

  // Receptionist appointment booking
  const [bookingPatients, setBookingPatients] = useState([]);
  const [bookingPatientSearch, setBookingPatientSearch] = useState("");
  const [bookingDepartments, setBookingDepartments] = useState([]);
  const [bookingDoctors, setBookingDoctors] = useState([]);
  const [bookingSlots, setBookingSlots] = useState([]);
  const [bookingForm, setBookingForm] = useState({ patient_id: "", department_id: "", doctor_id: "", slot_date: "", slot_id: "" });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingConfirmation, setBookingConfirmation] = useState(null);


  // Receptionist appointment directory and cancellation
  const [receptionAppointments, setReceptionAppointments] = useState([]);
  const [receptionAppointmentSearch, setReceptionAppointmentSearch] = useState("");
  const [receptionAppointmentStatus, setReceptionAppointmentStatus] = useState("");
  const [receptionAppointmentDate, setReceptionAppointmentDate] = useState("");
  const [receptionAppointmentLoading, setReceptionAppointmentLoading] = useState(false);
  const [receptionAppointmentError, setReceptionAppointmentError] = useState("");
  const [receptionAppointmentMessage, setReceptionAppointmentMessage] = useState("");
  const [cancelAppointment, setCancelAppointment] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSaving, setCancelSaving] = useState(false);

  // Receptionist patient check-in
  const [checkinRows, setCheckinRows] = useState([]);
  const [checkinSearch, setCheckinSearch] = useState("");
  const [checkinDate, setCheckinDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinSavingId, setCheckinSavingId] = useState(null);
  const [checkinError, setCheckinError] = useState("");
  const [checkinMessage, setCheckinMessage] = useState("");


  // Receptionist read-only patient history
  const [receptionHistoryRows, setReceptionHistoryRows] = useState([]);
  const [receptionHistorySearch, setReceptionHistorySearch] = useState("");
  const [receptionHistoryDoctor, setReceptionHistoryDoctor] = useState("");
  const [receptionHistoryFrom, setReceptionHistoryFrom] = useState("");
  const [receptionHistoryTo, setReceptionHistoryTo] = useState("");
  const [receptionHistorySelected, setReceptionHistorySelected] = useState(null);
  const [receptionHistoryLoading, setReceptionHistoryLoading] = useState(false);
  const [receptionHistoryError, setReceptionHistoryError] = useState("");

  // Admin department management state
  const [departments, setDepartments] = useState([]);
  const [departmentSearch, setDepartmentSearch] = useState("");
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentMessage, setDepartmentMessage] = useState("");
  const [departmentError, setDepartmentError] = useState("");
  const [editingDepartmentId, setEditingDepartmentId] = useState(null);
  const [departmentForm, setDepartmentForm] = useState({ department_name: "", description: "" });
  const [patientSearch, setPatientSearch] = useState("");
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientMessage, setPatientMessage] = useState("");
  const [patientError, setPatientError] = useState("");
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [patientForm, setPatientForm] = useState({
    name: "", email: "", phone: "", date_of_birth: "",
    gender: "", blood_group: "", address: ""
  });

  // Admin appointment directory state
  const [adminAppointments, setAdminAppointments] = useState([]);
  const [appointmentSearch, setAppointmentSearch] = useState("");
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState("all");
  const [appointmentDateFilter, setAppointmentDateFilter] = useState("");
  const [appointmentCounts, setAppointmentCounts] = useState({});
  const [appointmentTotal, setAppointmentTotal] = useState(0);
  const [appointmentLoading, setAppointmentLoading] = useState(false);
  const [appointmentError, setAppointmentError] = useState("");

  // Admin leave request directory state
  const [adminLeaves, setAdminLeaves] = useState([]);
  const [leaveSearch, setLeaveSearch] = useState("");
  const [leaveStatusFilter, setLeaveStatusFilter] = useState("all");
  const [leaveCounts, setLeaveCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [leaveTotal, setLeaveTotal] = useState(0);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [leaveMessage, setLeaveMessage] = useState("");

  // Signed-in doctor's profile
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [doctorProfileForm, setDoctorProfileForm] = useState({ name: "", phone: "" });
  const [doctorProfileLoading, setDoctorProfileLoading] = useState(false);
  const [doctorProfileSaving, setDoctorProfileSaving] = useState(false);
  const [doctorProfileError, setDoctorProfileError] = useState("");
  const [doctorProfileMessage, setDoctorProfileMessage] = useState("");

  // Signed-in doctor's weekly availability
  const [myDoctorSchedules, setMyDoctorSchedules] = useState([]);
  const [myScheduleLoading, setMyScheduleLoading] = useState(false);
  const [myScheduleError, setMyScheduleError] = useState("");
  const [availabilityForm, setAvailabilityForm] = useState({ slot_date: new Date().toISOString().slice(0,10), start_time: "09:00", end_time: "13:00", slot_duration: "15" });
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const [availabilitySlots, setAvailabilitySlots] = useState([]);
  const [emergencyForm, setEmergencyForm] = useState({ from_date: new Date().toISOString().slice(0,10), to_date: new Date().toISOString().slice(0,10), from_time: "", to_time: "", reason: "" });
  const [emergencySaving, setEmergencySaving] = useState(false);
  const [emergencyResult, setEmergencyResult] = useState(null);
  const [receptionProfile, setReceptionProfile] = useState(null);
  const [receptionProfileLoading, setReceptionProfileLoading] = useState(false);

  // Signed-in patient profile (read-only data from the authenticated API).
  const [patientProfile, setPatientProfile] = useState(null);
  const [patientProfileLoading, setPatientProfileLoading] = useState(false);
  const [patientProfileError, setPatientProfileError] = useState("");
  const [patientProfileForm, setPatientProfileForm] = useState({ name: "", email: "", phone: "", address: "", gender: "" });
  const [patientProfileEditing, setPatientProfileEditing] = useState(false);
  const [patientProfileSaving, setPatientProfileSaving] = useState(false);
  const [patientProfileMessage, setPatientProfileMessage] = useState("");

  // Patient appointment booking
  const [patientDepartments, setPatientDepartments] = useState([]);
  const [patientDoctors, setPatientDoctors] = useState([]);
  const [patientSlots, setPatientSlots] = useState([]);

  const [patientBookingForm, setPatientBookingForm] = useState({
    department_id: "",
    doctor_id: "",
    slot_date: "",
    slot_id: ""
  });

  const [patientBookingLoading, setPatientBookingLoading] = useState(false);
  const [patientBookingSaving, setPatientBookingSaving] = useState(false);
  const [patientBookingError, setPatientBookingError] = useState("");
  const [patientBookingMessage, setPatientBookingMessage] = useState("");
  const [patientBookingConfirmation, setPatientBookingConfirmation] = useState(null);

  // Patient appointments
  const [patientAppointments, setPatientAppointments] = useState([]);
  const [patientAppointmentsLoading, setPatientAppointmentsLoading] = useState(false);
  const [patientAppointmentsError, setPatientAppointmentsError] = useState("");
  const [patientCancelId, setPatientCancelId] = useState(null);
  const [patientCancelReason, setPatientCancelReason] = useState("");
  const [patientCancelLoading, setPatientCancelLoading] = useState(false);

  // Patient medical history
  const [patientHistoryRecords, setPatientHistoryRecords] = useState([]);
  const [patientHistoryLoading, setPatientHistoryLoading] = useState(false);
  const [patientHistoryError, setPatientHistoryError] = useState("");

  // Signed-in doctor's appointment directory
  const [myAppointments, setMyAppointments] = useState([]);
  const [myAppointmentSearch, setMyAppointmentSearch] = useState("");
  const [myAppointmentStatus, setMyAppointmentStatus] = useState("all");
  const [myAppointmentDate, setMyAppointmentDate] = useState("");
  const [myAppointmentLoading, setMyAppointmentLoading] = useState(false);
  const [myAppointmentError, setMyAppointmentError] = useState("");

  // Signed-in doctor's patient history
  const [doctorHistoryRecords, setDoctorHistoryRecords] = useState([]);
  const [doctorHistorySearch, setDoctorHistorySearch] = useState("");
  const [doctorHistoryLoading, setDoctorHistoryLoading] = useState(false);
  const [doctorHistoryError, setDoctorHistoryError] = useState("");
  const [selectedHistoryRecord, setSelectedHistoryRecord] = useState(null);


  // Signed-in doctor's consultation editor
  const [doctorConsultations, setDoctorConsultations] = useState([]);
  const [consultationSearch, setConsultationSearch] = useState("");
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [consultationForm, setConsultationForm] = useState({ symptoms: "", diagnosis: "", treatment_plan: "", consultation_notes: "", followup_date: "" });
  const [consultationLoading, setConsultationLoading] = useState(false);
  const [consultationSaving, setConsultationSaving] = useState(false);
  const [consultationError, setConsultationError] = useState("");
  const [consultationMessage, setConsultationMessage] = useState("");


  // Signed-in doctor's leave requests
  const [doctorLeaves, setDoctorLeaves] = useState([]);
  const [doctorLeaveCounts, setDoctorLeaveCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [doctorLeaveForm, setDoctorLeaveForm] = useState({ from_date: "", to_date: "", from_time: "", to_time: "", reason: "" });
  const [doctorLeaveLoading, setDoctorLeaveLoading] = useState(false);
  const [doctorLeaveSaving, setDoctorLeaveSaving] = useState(false);
  const [doctorLeaveError, setDoctorLeaveError] = useState("");
  const [doctorLeaveMessage, setDoctorLeaveMessage] = useState("");

  // Admin doctor schedule management
  const [doctorSchedules, setDoctorSchedules] = useState([]);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ doctor_id: "", working_day: "Monday", start_time: "09:00", end_time: "17:00", slot_duration: 15 });

  const dashboard = Boolean(currentUser);
  const selectedRoleData = roles.find(role => role.name === selectedRole);
  const menuItems = currentUser ? roleMenus[currentUser.role] || [] : [];

  function expireSession() {
    const role = currentUser?.role || "Admin";
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    setCurrentUser(null);
    setSelectedRole(role);
    setIsRegister(false);
    setActiveSection("overview");
    setDoctors([]);
    setUsers([]);
    setReceptionists([]);
    setPatients([]);
    setDashboardSummary(null);
    setDashboardSummaryError("");
    setEmail("");
    setPassword("");
    setMessage("Your session has expired. Please sign in again.");
    setDoctorError("");
    setUserError("");
  }

  async function authorizedFetch(url, options = {}) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      expireSession();
      throw new Error("__SESSION_EXPIRED__");
    }
    return response;
  }

  async function loadAdminAppointments() {
    setAppointmentLoading(true);
    setAppointmentError("");
    try {
      const params = new URLSearchParams();
      if (appointmentSearch.trim()) params.set("search", appointmentSearch.trim());
      if (appointmentStatusFilter && appointmentStatusFilter !== "all") params.set("status", appointmentStatusFilter);
      if (appointmentDateFilter) params.set("appointment_date", appointmentDateFilter);
      const response = await authorizedFetch(`${API_URL}/admin/appointments?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load appointments.");
      setAdminAppointments(Array.isArray(data.appointments) ? data.appointments : []);
      setAppointmentTotal(Number(data.total || 0));
      setAppointmentCounts(data.statuses || {});
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setAppointmentError(error.message || "Unable to connect to the appointment API.");
      setAdminAppointments([]);
      setAppointmentTotal(0);
      setAppointmentCounts({});
    } finally {
      setAppointmentLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "appointments") loadAdminAppointments();
  }, [currentUser, activeSection]);

  async function loadMyDoctorAppointments(searchValue = myAppointmentSearch, statusValue = myAppointmentStatus, dateValue = myAppointmentDate) {
    setMyAppointmentLoading(true);
    setMyAppointmentError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (statusValue !== "all") params.set("status", statusValue);
      if (dateValue) params.set("appointment_date", dateValue);
      const response = await authorizedFetch(`${API_URL}/admin/my-appointments?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your appointments.");
      setMyAppointments(Array.isArray(data.appointments) ? data.appointments : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setMyAppointmentError(error.message || "Unable to connect to your appointments API.");
      setMyAppointments([]);
    } finally { setMyAppointmentLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "appointments") loadMyDoctorAppointments("", "all", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadMyDoctorSchedules() {
    setMyScheduleLoading(true);
    setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-schedules`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your availability.");
      setMyDoctorSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setMyScheduleError(error.message || "Unable to connect to the doctor availability API.");
      setMyDoctorSchedules([]);
    } finally { setMyScheduleLoading(false); }
  }

  async function loadMyDateSlots(slotDate = availabilityForm.slot_date) {
    if (!slotDate) return;
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-date-slots?slot_date=${encodeURIComponent(slotDate)}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load date slots.");
      setAvailabilitySlots(Array.isArray(data) ? data : []);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to load slots."); }
  }

  async function publishMyAvailability(event) {
    event.preventDefault(); setAvailabilitySaving(true); setAvailabilityMessage(""); setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-availability`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ ...availabilityForm, slot_duration: Number(availabilityForm.slot_duration) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to publish availability.");
      setAvailabilityMessage(`${data.message} ${data.created_slots} new slot(s) created.`);
      await loadMyDoctorSchedules(); await loadMyDateSlots();
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to publish availability."); }
    finally { setAvailabilitySaving(false); }
  }

  async function submitEmergencyLeave(event) {
    event.preventDefault(); setEmergencySaving(true); setEmergencyResult(null); setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-emergency-leave`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(emergencyForm) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to process emergency leave.");
      setEmergencyResult(data); await loadMyDoctorSchedules(); await loadMyDateSlots(); await loadMyDoctorLeaves();
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to submit emergency leave."); }
    finally { setEmergencySaving(false); }
  }

  async function loadReceptionistReadOnlyProfile() {
    setReceptionProfileLoading(true);
    try {
      const response = await authorizedFetch(`${API_URL}/admin/reception/my-profile`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load profile."); setReceptionProfile(data);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionProfile({ error: error.message }); }
    finally { setReceptionProfileLoading(false); }
  }

  async function loadMyPatientProfile() {
    setPatientProfileLoading(true);
    setPatientProfileError("");
    try {
      const response = await authorizedFetch(`${API_URL}/auth/my-profile`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your patient profile.");
      setPatientProfile(data);
      setPatientProfileForm({ name: data.name || "", email: data.email || "", phone: data.phone || "", address: data.address || "", gender: data.gender || "" });
      setPatientProfileEditing(false);
      setPatientProfileMessage("");
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientProfile(null);
        setPatientProfileError(error.message || "Unable to connect to the patient profile API.");
      }
    } finally {
      setPatientProfileLoading(false);
    }
  }

  async function saveMyPatientProfile(event) {
    event.preventDefault();
    setPatientProfileSaving(true);
    setPatientProfileError("");
    setPatientProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/auth/my-profile`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: patientProfileForm.name.trim(),
          email: patientProfileForm.email.trim(),
          phone: patientProfileForm.phone.trim() || null,
          address: patientProfileForm.address.trim() || null,
          gender: patientProfileForm.gender || null
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update your profile.");
      setPatientProfile(data);
      setPatientProfileForm({ name: data.name || "", email: data.email || "", phone: data.phone || "", address: data.address || "", gender: data.gender || "" });
      setPatientProfileEditing(false);
      setPatientProfileMessage(data.message || "Profile updated successfully.");
      setCurrentUser(previous => previous ? { ...previous, name: data.name, email: data.email } : previous);
      const savedUser = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...savedUser, name: data.name, email: data.email }));
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientProfileError(error.message || "Unable to update your profile.");
    } finally {
      setPatientProfileSaving(false);
    }
  }

  async function loadPatientDepartments() {
    setPatientBookingLoading(true);
    setPatientBookingError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/departments`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load departments.");
      setPatientDepartments(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load departments.");
    } finally { setPatientBookingLoading(false); }
  }

  async function loadPatientDoctors(departmentId) {
    setPatientBookingError("");
    setPatientDoctors([]);
    setPatientSlots([]);
    setPatientBookingForm(v => ({ ...v, doctor_id: "", slot_id: "" }));
    if (!departmentId) return;
    try {
      const response = await authorizedFetch(`${API_URL}/patient/doctors?department_id=${encodeURIComponent(departmentId)}`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load doctors.");
      setPatientDoctors(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load doctors.");
    }
  }

  async function loadPatientSlots(doctorId, slotDate) {
    setPatientSlots([]);
    setPatientBookingForm(v => ({ ...v, slot_id: "" }));
    setPatientBookingError("");
    if (!doctorId || !slotDate) return;
    setPatientBookingLoading(true);
    try {
      const params = new URLSearchParams({ doctor_id: String(doctorId), slot_date: slotDate });
      const response = await authorizedFetch(`${API_URL}/patient/available-slots?${params.toString()}`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load available slots.");
      setPatientSlots(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load available slots.");
    } finally { setPatientBookingLoading(false); }
  }

  async function submitPatientBooking(event) {
    event.preventDefault();
    if (!patientBookingForm.slot_id) {
      setPatientBookingError("Please select an available time slot.");
      return;
    }
    setPatientBookingSaving(true);
    setPatientBookingError("");
    setPatientBookingMessage("");
    setPatientBookingConfirmation(null);
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ slot_id: Number(patientBookingForm.slot_id) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to book appointment.");
      setPatientBookingConfirmation(data);
      setPatientBookingMessage(data.message || "Appointment booked successfully.");
      setPatientBookingForm(v => ({ ...v, slot_id: "" }));
      await loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date);
      await loadPatientAppointments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to book appointment.");
    } finally { setPatientBookingSaving(false); }
  }

  async function loadPatientAppointments() {
    setPatientAppointmentsLoading(true);
    setPatientAppointmentsError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your appointments.");
      setPatientAppointments(Array.isArray(data.appointments) ? data.appointments : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientAppointments([]);
        setPatientAppointmentsError(error.message || "Unable to load appointments.");
      }
    } finally { setPatientAppointmentsLoading(false); }
  }

  async function cancelPatientAppointment(appointmentId) {
    if (!patientCancelReason.trim() || patientCancelReason.trim().length < 3) {
      setPatientAppointmentsError("Please enter a cancellation reason (at least 3 characters).");
      return;
    }
    setPatientCancelLoading(true);
    setPatientAppointmentsError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments/${appointmentId}/cancel`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ cancellation_reason: patientCancelReason.trim() })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to cancel appointment.");
      setPatientCancelId(null);
      setPatientCancelReason("");
      await loadPatientAppointments();
      await loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientAppointmentsError(error.message || "Unable to cancel appointment.");
    } finally { setPatientCancelLoading(false); }
  }

  async function loadPatientMedicalHistory() {
    setPatientHistoryLoading(true);
    setPatientHistoryError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/medical-history`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load medical history.");
      setPatientHistoryRecords(Array.isArray(data.records) ? data.records : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientHistoryRecords([]);
        setPatientHistoryError(error.message || "Unable to load medical history.");
      }
    } finally { setPatientHistoryLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "availability") { loadMyDoctorSchedules(); loadMyDateSlots(); }
    if (currentUser?.role === "Receptionist" && activeSection === "profile") loadReceptionistReadOnlyProfile();
    if (currentUser?.role === "Patient" && activeSection === "profile") loadMyPatientProfile();
    if (currentUser?.role === "Patient" && activeSection === "booking") loadPatientDepartments();
    if (currentUser?.role === "Patient" && activeSection === "appointments") loadPatientAppointments();
    if (currentUser?.role === "Patient" && activeSection === "history") loadPatientMedicalHistory();
  }, [currentUser, activeSection]);


  async function loadDoctorPatientHistory(searchValue = doctorHistorySearch) {
    setDoctorHistoryLoading(true); setDoctorHistoryError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/my-patient-history?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patient history.");
      const records = Array.isArray(data.records) ? data.records : [];
      setDoctorHistoryRecords(records);
      setSelectedHistoryRecord(current => current ? records.find(item => item.appointment_id === current.appointment_id) || null : null);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorHistoryError(error.message || "Unable to connect to the patient history API.");
      setDoctorHistoryRecords([]); setSelectedHistoryRecord(null);
    } finally { setDoctorHistoryLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "history") loadDoctorPatientHistory("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);


  async function loadDoctorConsultations(searchValue = consultationSearch) {
    setConsultationLoading(true); setConsultationError(""); setConsultationMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/my-consultations?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load consultations.");
      const records = Array.isArray(data.consultations) ? data.consultations : [];
      setDoctorConsultations(records);
      setSelectedConsultation(current => current ? records.find(item => item.appointment_id === current.appointment_id) || null : null);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setConsultationError(error.message || "Unable to connect to the consultation API."); setDoctorConsultations([]); setSelectedConsultation(null);
    } finally { setConsultationLoading(false); }
  }

  function chooseConsultation(item) {
    setSelectedConsultation(item);
    setConsultationForm({ symptoms: item.symptoms || "", diagnosis: item.diagnosis || "", treatment_plan: item.treatment_plan || "", consultation_notes: item.consultation_notes || "", followup_date: item.followup_date || "" });
    setConsultationMessage(""); setConsultationError("");
  }

  async function saveDoctorConsultation(event) {
    event.preventDefault();
    if (!selectedConsultation) return;
    setConsultationSaving(true); setConsultationError(""); setConsultationMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-consultations/${selectedConsultation.appointment_id}`, { method: "PUT", headers: getAuthHeaders(true), body: JSON.stringify({ ...consultationForm, followup_date: consultationForm.followup_date || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save consultation.");
      setConsultationMessage(data.message || "Consultation saved successfully.");
      await loadDoctorConsultations();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setConsultationError(error.message || "Unable to save consultation.");
    } finally { setConsultationSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "consultations") loadDoctorConsultations("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorProfile() {
    setDoctorProfileLoading(true);
    setDoctorProfileError("");
    setDoctorProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-profile`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load profile.");
      setDoctorProfile(data);
      setDoctorProfileForm({ name: data.name || "", phone: data.phone || "" });
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDoctorProfileError(error.message || "Unable to load profile.");
    } finally { setDoctorProfileLoading(false); }
  }

  async function saveDoctorProfile(event) {
    event.preventDefault();
    if (!doctorProfileForm.name.trim()) { setDoctorProfileError("Enter your name."); return; }
    if (doctorProfileForm.phone && !isValidPhone(doctorProfileForm.phone)) { setDoctorProfileError("Phone number must contain exactly 10 digits."); return; }
    setDoctorProfileSaving(true); setDoctorProfileError(""); setDoctorProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-profile`, {
        method: "PUT", headers: getAuthHeaders(true),
        body: JSON.stringify({ name: doctorProfileForm.name.trim(), phone: doctorProfileForm.phone || null })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update profile.");
      setDoctorProfile(data.profile);
      setDoctorProfileForm({ name: data.profile.name || "", phone: data.profile.phone || "" });
      setCurrentUser(previous => {
        const updated = { ...previous, name: data.profile.name, phone: data.profile.phone };
        localStorage.setItem("user", JSON.stringify(updated));
        return updated;
      });
      setDoctorProfileMessage(data.message || "Profile updated successfully.");
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDoctorProfileError(error.message || "Unable to update profile.");
    } finally { setDoctorProfileSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "profile") loadDoctorProfile();
  }, [currentUser?.role, activeSection]);

  async function loadMyDoctorLeaves() {
    setDoctorLeaveLoading(true); setDoctorLeaveError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your leave requests.");
      setDoctorLeaves(Array.isArray(data.leaves) ? data.leaves : []);
      setDoctorLeaveCounts(data.statuses || { pending: 0, approved: 0, rejected: 0 });
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to connect to the leave API."); setDoctorLeaves([]);
    } finally { setDoctorLeaveLoading(false); }
  }

  async function submitDoctorLeave(event) {
    event.preventDefault(); setDoctorLeaveSaving(true); setDoctorLeaveError(""); setDoctorLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(doctorLeaveForm) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to submit leave request.");
      setDoctorLeaveMessage(data.message || "Leave request submitted.");
      setDoctorLeaveForm({ from_date: "", to_date: "", from_time: "", to_time: "", reason: "" });
      await loadMyDoctorLeaves();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to submit leave request.");
    } finally { setDoctorLeaveSaving(false); }
  }

  async function cancelDoctorLeave(leaveId) {
    if (!window.confirm("Cancel this pending leave request?")) return;
    setDoctorLeaveLoading(true); setDoctorLeaveError(""); setDoctorLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves/${leaveId}`, { method: "DELETE", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to cancel leave request.");
      setDoctorLeaveMessage(data.message || "Leave request cancelled.");
      await loadMyDoctorLeaves();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to cancel leave request.");
    } finally { setDoctorLeaveLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "leaves") loadMyDoctorLeaves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorSchedules(searchValue = scheduleSearch) {
    setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/schedules?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load doctor schedules.");
      setDoctorSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setScheduleError(error.message || "Unable to connect to the schedule API."); setDoctorSchedules([]);
    } finally { setScheduleLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "schedules") {
      loadDoctorSchedules("");
      if (doctors.length === 0) loadDoctors("");
    }
  }, [currentUser, activeSection]);

  function resetScheduleForm() {
    setScheduleForm({ doctor_id: "", working_day: "Monday", start_time: "09:00", end_time: "17:00", slot_duration: 15 });
    setEditingScheduleId(null);
  }

  function editSchedule(item) {
    setEditingScheduleId(item.schedule_id);
    setScheduleForm({ doctor_id: String(item.doctor_id), working_day: item.working_day, start_time: item.start_time, end_time: item.end_time, slot_duration: item.slot_duration });
    setScheduleMessage(""); setScheduleError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveSchedule(event) {
    event.preventDefault(); setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const payload = { working_day: scheduleForm.working_day, start_time: scheduleForm.start_time, end_time: scheduleForm.end_time, slot_duration: Number(scheduleForm.slot_duration) };
      if (!editingScheduleId) payload.doctor_id = Number(scheduleForm.doctor_id);
      const response = await authorizedFetch(`${API_URL}/admin/schedules${editingScheduleId ? `/${editingScheduleId}` : ""}`, { method: editingScheduleId ? "PUT" : "POST", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save schedule.");
      setScheduleMessage(editingScheduleId ? "Doctor schedule updated successfully." : "Doctor schedule created successfully.");
      resetScheduleForm(); await loadDoctorSchedules("");
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setScheduleError(error.message || "Unable to save schedule."); }
    finally { setScheduleLoading(false); }
  }

  async function deleteSchedule(item) {
    if (!window.confirm(`Delete ${item.doctor_name}'s ${item.working_day} schedule?`)) return;
    setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/schedules/${item.schedule_id}`, { method: "DELETE", headers: getAuthHeaders() });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Unable to delete schedule.");
      setScheduleMessage("Schedule deleted successfully."); await loadDoctorSchedules("");
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setScheduleError(error.message || "Unable to delete schedule."); }
    finally { setScheduleLoading(false); }
  }

  async function loadAdminLeaves(searchValue = leaveSearch, statusValue = leaveStatusFilter) {
    setLeaveLoading(true);
    setLeaveError("");
    setLeaveMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (statusValue && statusValue !== "all") params.set("status", statusValue);
      const response = await authorizedFetch(`${API_URL}/admin/leaves?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load leave requests.");
      setAdminLeaves(Array.isArray(data.leaves) ? data.leaves : []);
      setLeaveTotal(Number(data.total || 0));
      setLeaveCounts(data.statuses || { pending: 0, approved: 0, rejected: 0 });
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setLeaveError(error.message || "Unable to connect to the leave management API.");
      setAdminLeaves([]); setLeaveTotal(0);
    } finally { setLeaveLoading(false); }
  }

  async function reviewLeave(leaveId, status) {
    const action = status.toLowerCase();
    if (!window.confirm(`Are you sure you want to ${action} this leave request?`)) return;
    setLeaveLoading(true); setLeaveError(""); setLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/leaves/${leaveId}/status`, {
        method: "PATCH", headers: getAuthHeaders(true), body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} leave request.`);
      setLeaveMessage(data.message || `Leave request ${action}d successfully.`);
      await loadAdminLeaves();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setLeaveError(error.message || "Unable to update leave request.");
    } finally { setLeaveLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "leaves") loadAdminLeaves();
  }, [currentUser, activeSection]);

  function clearForm() {
    setName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setMessage("");
  }

  function openLogin(role) {
    setSelectedRole(role);
    setIsRegister(false);
    clearForm();
  }

  function goBack() {
    setSelectedRole(null);
    setIsRegister(false);
    clearForm();
  }

  async function handleRegister(event) {
    event.preventDefault();
    setMessage("");

    if (!isValidEmail(email)) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (!isValidPhone(phone)) {
      setMessage("Phone number must contain exactly 10 digits.");
      return;
    }
    if (password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), password, phone })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Registration failed.");
      setIsRegister(false);
      clearForm();
      setMessage("Account created successfully. Please sign in.");
    } catch (error) {
      setMessage(error.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Login failed.");
      if (data.role?.toLowerCase() !== selectedRole?.toLowerCase()) {
        throw new Error("This account does not belong to the selected portal.");
      }
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data));
      setCurrentUser(data);
      setActiveSection("overview");
      setSelectedRole(null);
      clearForm();
    } catch (error) {
      setMessage(error.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    const confirmed = window.confirm(
      `Are you sure you want to log out of your ${currentUser?.role || "account"}?`
    );
    if (!confirmed) return;
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    setCurrentUser(null);
    setSelectedRole(null);
    setActiveSection("overview");
    setDoctors([]);
    setUsers([]);
    setReceptionists([]);
    setPatients([]);
    setDashboardSummary(null);
    setDashboardSummaryError("");
    clearForm();
  }

  function getAuthHeaders(json = false) {
    const token = localStorage.getItem("access_token");
    return {
      ...(json ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`
    };
  }

  async function loadDepartments(searchValue = departmentSearch) {
    setDepartmentLoading(true);
    setDepartmentError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/departments?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load departments.");
      setDepartments(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDepartmentError(error.message || "Unable to connect to the backend.");
      setDepartments([]);
    } finally {
      setDepartmentLoading(false);
    }
  }

  function resetDepartmentForm() {
    setDepartmentForm({ department_name: "", description: "" });
    setEditingDepartmentId(null);
  }

  async function saveDepartment(event) {
    event.preventDefault();
    setDepartmentLoading(true);
    setDepartmentMessage("");
    setDepartmentError("");
    try {
      const editing = editingDepartmentId !== null;
      const response = await authorizedFetch(
        editing ? `${API_URL}/admin/departments/${editingDepartmentId}` : `${API_URL}/admin/departments`,
        {
          method: editing ? "PUT" : "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify(departmentForm)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save department.");
      setDepartmentMessage(editing ? "Department updated successfully." : "Department created successfully.");
      resetDepartmentForm();
      await loadDepartments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDepartmentError(error.message || "Unable to save department.");
    } finally {
      setDepartmentLoading(false);
    }
  }

  function editDepartment(department) {
    setEditingDepartmentId(department.department_id);
    setDepartmentForm({ department_name: department.department_name || "", description: department.description || "" });
    setDepartmentMessage("");
    setDepartmentError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteDepartment(department) {
    if (!window.confirm(`Delete department "${department.department_name}"?`)) return;
    setDepartmentLoading(true);
    setDepartmentMessage("");
    setDepartmentError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/departments/${department.department_id}`, {
        method: "DELETE", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete department.");
      setDepartmentMessage("Department deleted successfully.");
      await loadDepartments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDepartmentError(error.message || "Unable to delete department.");
    } finally {
      setDepartmentLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "departments") loadDepartments("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorDashboardSummary() {
    setDoctorDashboardLoading(true);
    setDoctorDashboardError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-dashboard/summary`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your dashboard statistics.");
      setDoctorDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorDashboardError(error.message || "Unable to connect to the doctor dashboard API.");
      setDoctorDashboardSummary(null);
    } finally { setDoctorDashboardLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "overview") loadDoctorDashboardSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadReceptionPatients(searchValue = receptionPatientSearch) {
    setReceptionPatientLoading(true);
    setReceptionPatientError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patient records.");
      setReceptionPatients(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionPatientError(error.message || "Unable to connect to the patient API.");
      setReceptionPatients([]);
    } finally { setReceptionPatientLoading(false); }
  }

  async function submitReceptionPatient(event) {
    event.preventDefault();
    setReceptionPatientSaving(true);
    setReceptionPatientError("");
    setReceptionPatientMessage("");
    try {
      if (!isValidPhone(receptionPatientForm.phone)) throw new Error("Enter a valid 10-digit phone number.");
      if (!isValidEmail(receptionPatientForm.email)) throw new Error("Enter a valid email address.");
      const payload = { ...receptionPatientForm, date_of_birth: receptionPatientForm.date_of_birth || null, gender: receptionPatientForm.gender || null, blood_group: receptionPatientForm.blood_group || null, address: receptionPatientForm.address.trim() || null };
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to register patient.");
      setReceptionPatientMessage(`Patient registered successfully. Patient ID: ${data.patient_id}. OP number will be assigned when an appointment is booked.`);
      setReceptionPatientForm({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
      await loadReceptionPatients("");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionPatientError(error.message || "Unable to register patient.");
    } finally { setReceptionPatientSaving(false); }
  }

  function startReceptionPatientEdit(patient) {
    setReceptionPatientEditing(patient.patient_id);
    setReceptionPatientEditForm({ name: patient.name || "", phone: patient.phone || "", date_of_birth: patient.date_of_birth || "", gender: patient.gender || "", blood_group: patient.blood_group || "", address: patient.address || "" });
    setReceptionPatientDetail(null);
    setReceptionPatientError("");
    setReceptionPatientMessage("");
  }

  async function saveReceptionPatientEdit(event) {
    event.preventDefault();
    if (!receptionPatientEditing) return;
    setReceptionPatientSaving(true); setReceptionPatientError(""); setReceptionPatientMessage("");
    try {
      if (!isValidPhone(receptionPatientEditForm.phone)) throw new Error("Enter a valid 10-digit phone number.");
      const payload = { ...receptionPatientEditForm, date_of_birth: receptionPatientEditForm.date_of_birth || null, gender: receptionPatientEditForm.gender || null, blood_group: receptionPatientEditForm.blood_group || null, address: receptionPatientEditForm.address.trim() || null };
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients/${receptionPatientEditing}`, { method: "PUT", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update patient.");
      setReceptionPatientMessage("Patient details updated successfully."); setReceptionPatientEditing(null);
      await loadReceptionPatients(receptionPatientSearch);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionPatientError(error.message || "Unable to update patient."); }
    finally { setReceptionPatientSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Receptionist" && (activeSection === "register" || activeSection === "patients")) loadReceptionPatients("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadReceptionDashboardSummary() {
    setReceptionDashboardLoading(true);
    setReceptionDashboardError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-reception-dashboard/summary`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load receptionist dashboard statistics.");
      setReceptionDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionDashboardError(error.message || "Unable to connect to the receptionist dashboard API.");
      setReceptionDashboardSummary(null);
    } finally { setReceptionDashboardLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Receptionist" && activeSection === "overview") loadReceptionDashboardSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDashboardSummary() {
    setDashboardSummaryLoading(true);
    setDashboardSummaryError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/dashboard/summary`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to load dashboard statistics.");
      }
      setDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDashboardSummaryError(error.message || "Unable to connect to the backend.");
      setDashboardSummary(null);
    } finally {
      setDashboardSummaryLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "overview") {
      loadDashboardSummary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctors(searchValue = doctorSearch) {
    setDoctorLoading(true);
    setDoctorError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/doctors?${params.toString()}`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your login session expired. Please log out and sign in again.");
        if (response.status === 403) throw new Error("Only an Admin account can manage doctors.");
        throw new Error(data.detail || "Unable to load doctors.");
      }
      setDoctors(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to connect to the backend.");
      setDoctors([]);
    } finally {
      setDoctorLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "doctors") {
      loadDoctors("");
    }
    // Load only when the Admin opens the Doctors section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function resetDoctorForm() {
    setDoctorForm({ name: "", email: "", password: "", phone: "", department_id: "" });
    setEditingDoctorId(null);
  }

  function updateDoctorField(field, value) {
    setDoctorForm(previous => ({ ...previous, [field]: value }));
  }

  async function submitDoctor(event) {
    event.preventDefault();
    setDoctorError("");
    setDoctorMessage("");

    if (doctorForm.name.trim().length < 2) {
      setDoctorError("Doctor name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(doctorForm.email)) {
      setDoctorError("Enter a valid doctor email address.");
      return;
    }
    if (!isValidPhone(doctorForm.phone)) {
      setDoctorError("Doctor phone number must contain exactly 10 digits.");
      return;
    }

    const departmentId = Number(doctorForm.department_id);
    if (!Number.isInteger(departmentId) || departmentId <= 0) {
      setDoctorError("Enter a valid Department ID from your departments table.");
      return;
    }

    if (!editingDoctorId && doctorForm.password.length < 6) {
      setDoctorError("Doctor password must contain at least 6 characters.");
      return;
    }

    const payload = {
      name: doctorForm.name.trim(),
      email: doctorForm.email.trim().toLowerCase(),
      phone: doctorForm.phone,
      department_id: departmentId
    };
    if (!editingDoctorId) payload.password = doctorForm.password;

    setDoctorLoading(true);
    try {
      const url = editingDoctorId
        ? `${API_URL}/admin/doctors/${editingDoctorId}`
        : `${API_URL}/admin/doctors`;
      const response = await authorizedFetch(url, {
        method: editingDoctorId ? "PUT" : "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save doctor.");

      const successText = editingDoctorId ? "Doctor details updated successfully." : "Doctor account created successfully.";
      resetDoctorForm();
      await loadDoctors("");
      setDoctorMessage(successText);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to save doctor.");
    } finally {
      setDoctorLoading(false);
    }
  }

  function startEditDoctor(doctor) {
    setEditingDoctorId(doctor.user_id);
    setDoctorForm({
      name: doctor.name || "",
      email: doctor.email || "",
      password: "",
      phone: doctor.phone || "",
      department_id: doctor.department_id == null ? "" : String(doctor.department_id)
    });
    setDoctorMessage("");
    setDoctorError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleDoctorStatus(doctor) {
    const action = doctor.is_active ? "deactivate" : "activate";
    if (!window.confirm(`Are you sure you want to ${action} Dr. ${doctor.name}?`)) return;

    setDoctorLoading(true);
    setDoctorError("");
    setDoctorMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(!doctor.is_active) });
      const response = await authorizedFetch(
        `${API_URL}/admin/doctors/${doctor.user_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} doctor.`);
      await loadDoctors();
      setDoctorMessage(data.message || `Doctor ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to update doctor status.");
    } finally {
      setDoctorLoading(false);
    }
  }

  async function loadUsers(searchValue = userSearch, roleValue = userRoleFilter) {
    setUserLoading(true);
    setUserError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (roleValue) params.set("role_name", roleValue);
      const response = await authorizedFetch(`${API_URL}/admin/users?${params.toString()}`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your login session expired. Please sign in again.");
        if (response.status === 403) throw new Error("Only an Admin can manage user accounts.");
        throw new Error(data.detail || "Unable to load user accounts.");
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to connect to the backend.");
      setUsers([]);
    } finally {
      setUserLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "users") {
      loadUsers("", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadPatients(searchValue = patientSearch) {
    setPatientLoading(true);
    setPatientError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(
        `${API_URL}/admin/patients?${params.toString()}`,
        { method: "GET", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patients.");
      setPatients(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to connect to the backend.");
      setPatients([]);
    } finally {
      setPatientLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "patients") {
      loadPatients("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function updatePatientField(field, value) {
    setPatientForm(previous => ({ ...previous, [field]: value }));
  }

  function resetPatientForm() {
    setPatientForm({
      name: "", email: "", phone: "", date_of_birth: "",
      gender: "", blood_group: "", address: ""
    });
    setEditingPatientId(null);
  }

  async function submitPatient(event) {
    event.preventDefault();
    setPatientError("");
    setPatientMessage("");

    if (patientForm.name.trim().length < 2) {
      setPatientError("Patient name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(patientForm.email)) {
      setPatientError("Enter a valid email address.");
      return;
    }
    if (patientForm.phone && !isValidPhone(patientForm.phone)) {
      setPatientError("Phone number must contain exactly 10 digits.");
      return;
    }

    const payload = {
      name: patientForm.name.trim(),
      email: patientForm.email.trim().toLowerCase(),
      phone: patientForm.phone || null,
      date_of_birth: patientForm.date_of_birth || null,
      gender: patientForm.gender || null,
      blood_group: patientForm.blood_group || null,
      address: patientForm.address.trim() || null
    };

    setPatientLoading(true);
    try {
      const response = await authorizedFetch(
        `${API_URL}/admin/patients/${editingPatientId}`,
        {
          method: "PUT",
          headers: getAuthHeaders(true),
          body: JSON.stringify(payload)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update patient.");
      resetPatientForm();
      await loadPatients("");
      setPatientMessage("Patient details updated successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to update patient.");
    } finally {
      setPatientLoading(false);
    }
  }

  function startEditPatient(patient) {
    setEditingPatientId(patient.patient_id);
    setPatientForm({
      name: patient.name || "",
      email: patient.email || "",
      phone: patient.phone || "",
      date_of_birth: patient.date_of_birth || "",
      gender: patient.gender || "",
      blood_group: patient.blood_group || "",
      address: patient.address || ""
    });
    setPatientError("");
    setPatientMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function togglePatientStatus(patient) {
    const nextStatus = !patient.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${patient.name}'s account?`)) return;

    setPatientLoading(true);
    setPatientError("");
    setPatientMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/patients/${patient.patient_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} patient.`);
      await loadPatients();
      setPatientMessage(data.message || `Patient ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to update patient status.");
    } finally {
      setPatientLoading(false);
    }
  }

  function renderPatientManagement() {
    const activeCount = patients.filter(item => item.is_active).length;
    const inactiveCount = patients.length - activeCount;

    return (
      <div className="dashboard-panel user-management-page">
        <div className="user-management-heading">
          <div>
            <span className="eyebrow">ADMIN PORTAL</span>
            <h2>Patient Management</h2>
            <p>View patient accounts and maintain accurate patient details.</p>
          </div>
          <button type="button" className="user-refresh-button"
            onClick={() => loadPatients(patientSearch)} disabled={patientLoading}>↻ Refresh</button>
        </div>

        {patientError && <p className="message user-alert user-alert-error" role="alert">{patientError}</p>}
        {patientMessage && <p className="message user-alert user-alert-success" role="status">✓ {patientMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Patients found</span><strong>{patients.length}</strong><small>Current result set</small></div>
          <div className="user-stat-card"><span>Active</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
        </div>

        <form className="doctor-form" onSubmit={submitPatient}>
          <h3>{editingPatientId ? `Edit Patient #${editingPatientId}` : "Select a patient from the list to edit"}</h3>
          <p className="dashboard-subtitle">Patient accounts are registered through the patient registration or receptionist workflow. This form edits existing records only.</p>

          <label htmlFor="patient-name">Full name</label>
          <input id="patient-name" value={patientForm.name}
            onChange={event => updatePatientField("name", event.target.value)}
            minLength={2} maxLength={120} required disabled={!editingPatientId} />

          <label htmlFor="patient-email">Email address</label>
          <input id="patient-email" type="email" value={patientForm.email}
            onChange={event => updatePatientField("email", event.target.value)}
            required disabled={!editingPatientId} />

          <label htmlFor="patient-phone">Phone number</label>
          <input id="patient-phone" type="tel" inputMode="numeric" maxLength={10}
            value={patientForm.phone}
            onChange={event => updatePatientField("phone", normalizePhone(event.target.value))}
            disabled={!editingPatientId} />

          <label htmlFor="patient-dob">Date of birth</label>
          <input id="patient-dob" type="date" value={patientForm.date_of_birth}
            onChange={event => updatePatientField("date_of_birth", event.target.value)}
            disabled={!editingPatientId} />

          <label htmlFor="patient-gender">Gender</label>
          <select id="patient-gender" value={patientForm.gender}
            onChange={event => updatePatientField("gender", event.target.value)}
            disabled={!editingPatientId}>
            <option value="">Not specified</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          <label htmlFor="patient-blood-group">Blood group</label>
          <select id="patient-blood-group" value={patientForm.blood_group}
            onChange={event => updatePatientField("blood_group", event.target.value)}
            disabled={!editingPatientId}>
            <option value="">Not specified</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(group =>
              <option key={group} value={group}>{group}</option>
            )}
          </select>

          <label htmlFor="patient-address">Address</label>
          <textarea id="patient-address" rows={3} value={patientForm.address}
            onChange={event => updatePatientField("address", event.target.value)}
            disabled={!editingPatientId} />

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={patientLoading || !editingPatientId}>
              {patientLoading ? "Saving..." : "Update Patient"}
            </button>
            {editingPatientId && <button className="back-button" type="button" onClick={resetPatientForm}>Cancel Edit</button>}
          </div>
        </form>

        <div className="user-directory-card">
          <div className="user-directory-title">
            <div><h3>Registered Patients</h3><p>Live records loaded from PostgreSQL. No sample records are generated.</p></div>
            <span className="user-record-count">{patients.length} records</span>
          </div>
          <form className="user-filter-bar" onSubmit={event => { event.preventDefault(); loadPatients(patientSearch); }}>
            <input type="search" placeholder="Search by patient name, email, phone or patient ID"
              value={patientSearch} onChange={event => setPatientSearch(event.target.value)} />
            <button type="submit" className="user-primary-button" disabled={patientLoading}>Search</button>
            <button type="button" className="user-secondary-button" disabled={patientLoading}
              onClick={() => { setPatientSearch(""); loadPatients(""); }}>Reset</button>
          </form>

          {patientLoading && <div className="user-empty-state">Loading patient records...</div>}
          {!patientLoading && patients.length === 0 && !patientError &&
            <div className="user-empty-state"><strong>No patients found</strong><span>There are no patient records matching your search.</span></div>}

          {!patientLoading && patients.length > 0 && (
            <div className="user-table-wrap">
              <table className="user-table">
                <thead><tr><th>Patient</th><th>Contact</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{patients.map(patient => (
                  <tr key={patient.patient_id}>
                    <td><div className="user-identity"><span className="user-avatar">{patient.name?.trim()?.charAt(0)?.toUpperCase() || "P"}</span><div><strong>{patient.name}</strong><small>Patient #{patient.patient_id}</small></div></div></td>
                    <td><div className="user-contact"><span>{patient.email}</span><small>{patient.phone || "No phone number"}</small></div></td>
                    <td><div className="user-contact"><span>{patient.gender || "—"} · {patient.blood_group || "—"}</span><small>DOB: {patient.date_of_birth || "—"}</small></div></td>
                    <td><span className={`user-status-pill ${patient.is_active ? "is-active" : "is-inactive"}`}><i />{patient.is_active ? "Active" : "Inactive"}</span></td>
                    <td><div className="user-action-buttons">
                      <button type="button" className="user-secondary-button" onClick={() => startEditPatient(patient)}>Edit</button>
                      <button type="button" className={patient.is_active ? "user-deactivate-button" : "user-activate-button"}
                        onClick={() => togglePatientStatus(patient)} disabled={patientLoading}>
                        {patient.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function loadReceptionists(searchValue = receptionistSearch) {
    setReceptionistLoading(true);
    setReceptionistError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(
        `${API_URL}/admin/receptionists?${params.toString()}`,
        { method: "GET", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load receptionists.");
      setReceptionists(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to connect to the backend.");
      setReceptionists([]);
    } finally {
      setReceptionistLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "receptionists") {
      loadReceptionists("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function updateReceptionistField(field, value) {
    setReceptionistForm(previous => ({ ...previous, [field]: value }));
  }

  function resetReceptionistForm() {
    setReceptionistForm({
      name: "", email: "", password: "", phone: "",
      employee_code: "", joining_date: ""
    });
    setEditingReceptionistId(null);
  }

  async function submitReceptionist(event) {
    event.preventDefault();
    setReceptionistError("");
    setReceptionistMessage("");

    if (receptionistForm.name.trim().length < 2) {
      setReceptionistError("Receptionist name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(receptionistForm.email)) {
      setReceptionistError("Enter a valid email address.");
      return;
    }
    if (!isValidPhone(receptionistForm.phone)) {
      setReceptionistError("Phone number must contain exactly 10 digits.");
      return;
    }
    if (!editingReceptionistId && receptionistForm.password.length < 8) {
      setReceptionistError("Password must contain at least 8 characters.");
      return;
    }
    if (receptionistForm.employee_code.trim().length < 2) {
      setReceptionistError("Enter a valid employee code.");
      return;
    }

    const payload = {
      name: receptionistForm.name.trim(),
      email: receptionistForm.email.trim().toLowerCase(),
      phone: receptionistForm.phone,
      employee_code: receptionistForm.employee_code.trim().toUpperCase(),
      joining_date: receptionistForm.joining_date || null
    };
    if (!editingReceptionistId) payload.password = receptionistForm.password;

    setReceptionistLoading(true);
    try {
      const url = editingReceptionistId
        ? `${API_URL}/admin/receptionists/${editingReceptionistId}`
        : `${API_URL}/admin/receptionists`;
      const response = await authorizedFetch(url, {
        method: editingReceptionistId ? "PUT" : "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save receptionist.");

      const success = editingReceptionistId
        ? "Receptionist details updated successfully."
        : "Receptionist account created successfully.";
      resetReceptionistForm();
      await loadReceptionists("");
      setReceptionistMessage(success);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to save receptionist.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  function startEditReceptionist(receptionist) {
    setEditingReceptionistId(receptionist.receptionist_id);
    setReceptionistForm({
      name: receptionist.name || "",
      email: receptionist.email || "",
      password: "",
      phone: receptionist.phone || "",
      employee_code: receptionist.employee_code || "",
      joining_date: receptionist.joining_date || ""
    });
    setReceptionistError("");
    setReceptionistMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleReceptionistStatus(receptionist) {
    const nextStatus = !receptionist.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${receptionist.name}?`)) return;

    setReceptionistLoading(true);
    setReceptionistError("");
    setReceptionistMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/receptionists/${receptionist.receptionist_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} receptionist.`);
      await loadReceptionists();
      setReceptionistMessage(data.message || `Receptionist ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to update receptionist status.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  async function deleteReceptionist(receptionist) {
    const confirmed = window.confirm(
      `Permanently delete ${receptionist.name}? This cannot be undone. Linked hospital records may prevent deletion.`
    );
    if (!confirmed) return;

    setReceptionistLoading(true);
    setReceptionistError("");
    setReceptionistMessage("");
    try {
      const response = await authorizedFetch(
        `${API_URL}/admin/users/${receptionist.user_id}`,
        { method: "DELETE", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete receptionist.");
      await loadReceptionists();
      setReceptionistMessage(data.message || "Receptionist deleted successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to delete receptionist.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  function renderReceptionistManagement() {
    const activeCount = receptionists.filter(item => item.is_active).length;
    const inactiveCount = receptionists.length - activeCount;

    return (
      <div className="dashboard-panel">
        <span className="eyebrow">ADMIN PORTAL</span>
        <h2>Receptionist Management</h2>
        <p>Create receptionist accounts and manage existing receptionist records.</p>

        {receptionistError && <p className="message" role="alert">{receptionistError}</p>}
        {receptionistMessage && <p className="message" role="status">{receptionistMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Total receptionists</span><strong>{receptionists.length}</strong><small>Database records</small></div>
          <div className="user-stat-card"><span>Active</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
        </div>

        <form onSubmit={submitReceptionist} className="doctor-form">
          <h3>{editingReceptionistId ? `Edit Receptionist #${editingReceptionistId}` : "Add New Receptionist"}</h3>

          <label htmlFor="receptionist-name">Full name</label>
          <input id="receptionist-name" type="text" value={receptionistForm.name}
            onChange={event => updateReceptionistField("name", event.target.value)}
            minLength={2} maxLength={120} required />

          <label htmlFor="receptionist-email">Email address</label>
          <input id="receptionist-email" type="email" value={receptionistForm.email}
            onChange={event => updateReceptionistField("email", event.target.value)} required />

          {!editingReceptionistId && (
            <>
              <label htmlFor="receptionist-password">Temporary password (minimum 8 characters)</label>
              <input id="receptionist-password" type="password" value={receptionistForm.password}
                onChange={event => updateReceptionistField("password", event.target.value)}
                minLength={8} maxLength={128} required />
            </>
          )}

          <label htmlFor="receptionist-phone">Phone number</label>
          <input id="receptionist-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
            placeholder="10-digit phone number" value={receptionistForm.phone}
            onChange={event => updateReceptionistField("phone", normalizePhone(event.target.value))}
            maxLength={10} minLength={10} required />

          <label htmlFor="receptionist-code">Employee code</label>
          <input id="receptionist-code" type="text" placeholder="Example: REC-001"
            value={receptionistForm.employee_code}
            onChange={event => updateReceptionistField("employee_code", event.target.value.toUpperCase())}
            minLength={2} maxLength={50} required />

          <label htmlFor="receptionist-joining-date">Joining date</label>
          <input id="receptionist-joining-date" type="date" value={receptionistForm.joining_date}
            onChange={event => updateReceptionistField("joining_date", event.target.value)} />

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={receptionistLoading}>
              {receptionistLoading ? "Saving..." : editingReceptionistId ? "Update Receptionist" : "Create Receptionist"}
            </button>
            {editingReceptionistId && (
              <button className="back-button" type="button" onClick={resetReceptionistForm}>Cancel Edit</button>
            )}
          </div>
        </form>

        <div className="doctor-list-section">
          <div className="user-directory-title">
            <div><h3>Registered Receptionists</h3><p>Records loaded from the hospital database.</p></div>
            <button type="button" className="user-refresh-button"
              onClick={() => loadReceptionists(receptionistSearch)} disabled={receptionistLoading}>↻ Refresh</button>
          </div>

          <form className="doctor-search" onSubmit={event => {
            event.preventDefault();
            loadReceptionists(receptionistSearch);
          }}>
            <input type="search" placeholder="Search name, email, phone or employee code"
              value={receptionistSearch} onChange={event => setReceptionistSearch(event.target.value)} />
            <button type="submit" className="back-button" disabled={receptionistLoading}>Search</button>
            <button type="button" className="back-button" disabled={receptionistLoading}
              onClick={() => { setReceptionistSearch(""); loadReceptionists(""); }}>Clear</button>
          </form>

          {receptionistLoading && <p>Loading receptionist records...</p>}
          {!receptionistLoading && receptionists.length === 0 && !receptionistError && (
            <p>No receptionist records found in the database.</p>
          )}

          {receptionists.length > 0 && (
            <div className="doctor-table-wrap">
              <table className="doctor-table">
                <thead><tr>
                  <th>ID</th><th>Name</th><th>Email</th><th>Phone</th>
                  <th>Employee Code</th><th>Joining Date</th><th>Status</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {receptionists.map(item => (
                    <tr key={item.receptionist_id}>
                      <td>{item.receptionist_id}</td>
                      <td>{item.name}</td>
                      <td>{item.email}</td>
                      <td>{item.phone || "—"}</td>
                      <td>{item.employee_code}</td>
                      <td>{item.joining_date || "—"}</td>
                      <td>{item.is_active ? "Active" : "Inactive"}</td>
                      <td>
                        <div className="doctor-row-actions">
                          <button type="button" className="back-button"
                            onClick={() => startEditReceptionist(item)}>Edit</button>
                          <button type="button" className="back-button"
                            onClick={() => toggleReceptionistStatus(item)} disabled={receptionistLoading}>
                            {item.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button type="button" className="user-delete-button"
                            onClick={() => deleteReceptionist(item)} disabled={receptionistLoading}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function changeUserStatus(user) {
    const nextStatus = !user.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${user.name}'s account?`)) return;

    setUserLoading(true);
    setUserError("");
    setUserMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/users/${user.user_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} account.`);
      await loadUsers();
      setUserMessage(data.message || `Account ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to update account status.");
    } finally {
      setUserLoading(false);
    }
  }

  async function deleteUserAccount(user) {
    const confirmed = window.confirm(
      `Permanently delete ${user.name} (${user.role})? This cannot be undone. If the account has linked hospital records, deletion will be blocked.`
    );
    if (!confirmed) return;

    setUserLoading(true);
    setUserError("");
    setUserMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/users/${user.user_id}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete account.");
      await loadUsers();
      setUserMessage(data.message || "Account deleted successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to delete account.");
    } finally {
      setUserLoading(false);
    }
  }

  function renderUserManagement() {
    const activeCount = users.filter(user => user.is_active).length;
    const inactiveCount = users.length - activeCount;
    const roleCounts = {
      Doctor: users.filter(user => user.role === "Doctor").length,
      Receptionist: users.filter(user => user.role === "Receptionist").length,
      Patient: users.filter(user => user.role === "Patient").length
    };

    return (
      <div className="dashboard-panel user-management-page">
        <div className="user-management-heading">
          <div>
            <span className="eyebrow">ADMINISTRATION</span>
            <h2>User Management</h2>
            <p>Manage hospital accounts, access and account status in one place.</p>
          </div>
          <button type="button" className="user-refresh-button" onClick={() => loadUsers(userSearch, userRoleFilter)} disabled={userLoading}>
            ↻ Refresh
          </button>
        </div>

        {userError && <p className="message user-alert user-alert-error" role="alert">{userError}</p>}
        {userMessage && <p className="message user-alert user-alert-success" role="status">✓ {userMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Total accounts</span><strong>{users.length}</strong><small>All managed roles</small></div>
          <div className="user-stat-card"><span>Active accounts</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive accounts</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
          <div className="user-stat-card"><span>Doctors / Reception / Patients</span><strong>{roleCounts.Doctor} / {roleCounts.Receptionist} / {roleCounts.Patient}</strong><small>By account type</small></div>
        </div>

        <div className="user-directory-card">
          <div className="user-directory-title">
            <div><h3>Account directory</h3><p>Search, filter and manage existing database accounts.</p></div>
            <span className="user-record-count">{users.length} records</span>
          </div>
          <form className="user-filter-bar" onSubmit={event => { event.preventDefault(); loadUsers(userSearch, userRoleFilter); }}>
            <input type="search" placeholder="Search name, email or phone" value={userSearch} onChange={event => setUserSearch(event.target.value)} />
            <select value={userRoleFilter} onChange={event => { setUserRoleFilter(event.target.value); loadUsers(userSearch, event.target.value); }} aria-label="Filter accounts by role">
              <option value="">All account types</option>
              <option value="Doctor">Doctors</option>
              <option value="Receptionist">Receptionists</option>
              <option value="Patient">Patients</option>
            </select>
            <button type="submit" className="user-primary-button" disabled={userLoading}>Search</button>
            <button type="button" className="user-secondary-button" disabled={userLoading} onClick={() => { setUserSearch(""); setUserRoleFilter(""); loadUsers("", ""); }}>Reset</button>
          </form>

          {userLoading && <div className="user-empty-state">Loading account records...</div>}
          {!userLoading && users.length === 0 && !userError && <div className="user-empty-state"><strong>No accounts found</strong><span>There are no records matching your search.</span></div>}

          {!userLoading && users.length > 0 && (
            <div className="user-table-wrap">
              <table className="user-table">
                <thead><tr><th>Account</th><th>Contact</th><th>Role</th><th>Status</th><th className="user-actions-heading">Actions</th></tr></thead>
                <tbody>{users.map(user => (
                  <tr key={user.user_id}>
                    <td><div className="user-identity"><span className={`user-avatar user-avatar-${user.role.toLowerCase()}`}>{user.name?.trim()?.charAt(0)?.toUpperCase() || "U"}</span><div><strong>{user.name}</strong><small>Account #{user.user_id}</small></div></div></td>
                    <td><div className="user-contact"><span>{user.email}</span><small>{user.phone || "No phone number"}</small></div></td>
                    <td><span className={`user-role-pill user-role-${user.role.toLowerCase()}`}>{user.role}</span></td>
                    <td><span className={`user-status-pill ${user.is_active ? "is-active" : "is-inactive"}`}><i />{user.is_active ? "Active" : "Inactive"}</span></td>
                    <td><div className="user-action-buttons">
                      <button type="button" className={user.is_active ? "user-deactivate-button" : "user-activate-button"} onClick={() => changeUserStatus(user)} disabled={userLoading}>{user.is_active ? "Deactivate" : "Activate"}</button>
                      <button type="button" className="user-delete-button" onClick={() => deleteUserAccount(user)} disabled={userLoading}>Delete</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <p className="user-management-note">For accounts linked to appointments or medical records, permanent deletion may be blocked. Deactivate those accounts to prevent future sign-in while preserving hospital history.</p>
      </div>
    );
  }

  function renderDoctorManagement() {
    return (
      <div className="dashboard-panel">
        <span className="eyebrow">ADMIN PORTAL</span>
        <h2>Doctor Management</h2>
        <p>Add doctors and manage existing doctor accounts stored in the hospital database.</p>

        {doctorError && <p className="message" role="alert">{doctorError}</p>}
        {doctorMessage && <p className="message" role="status">{doctorMessage}</p>}

        <form onSubmit={submitDoctor} className="doctor-form">
          <h3>{editingDoctorId ? `Edit Doctor #${editingDoctorId}` : "Add New Doctor"}</h3>

          <label htmlFor="doctor-name">Doctor name</label>
          <input id="doctor-name" type="text" value={doctorForm.name}
            onChange={event => updateDoctorField("name", event.target.value)}
            minLength={2} maxLength={120} required />

          <label htmlFor="doctor-email">Email address</label>
          <input id="doctor-email" type="email" value={doctorForm.email}
            onChange={event => updateDoctorField("email", event.target.value)}
            autoComplete="off" required />

          {!editingDoctorId && (
            <>
              <label htmlFor="doctor-password">Temporary password (minimum 6 characters)</label>
              <input id="doctor-password" type="password" value={doctorForm.password}
                onChange={event => updateDoctorField("password", event.target.value)}
                minLength={6} maxLength={128} required />
            </>
          )}

          <label htmlFor="doctor-phone">Phone number</label>
          <input id="doctor-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
            placeholder="10-digit phone number" value={doctorForm.phone}
            onChange={event => updateDoctorField("phone", normalizePhone(event.target.value))}
            maxLength={10} minLength={10} required />

          <label htmlFor="doctor-department">Department ID</label>
          <input id="doctor-department" type="number" min="1" step="1"
            value={doctorForm.department_id}
            onChange={event => updateDoctorField("department_id", event.target.value)}
            placeholder="Enter an existing department ID" required />
          <p className="dashboard-subtitle">
            Use an ID that already exists in your PostgreSQL departments table. No sample departments are created.
          </p>

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={doctorLoading}>
              {doctorLoading ? "Saving..." : editingDoctorId ? "Update Doctor" : "Add Doctor"}
            </button>
            {editingDoctorId && (
              <button className="back-button" type="button" onClick={resetDoctorForm}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        <div className="doctor-list-section">
          <h3>Registered Doctors</h3>
          <form className="doctor-search" onSubmit={event => {
            event.preventDefault();
            loadDoctors(doctorSearch);
          }}>
            <input type="search" placeholder="Search by doctor name or email"
              value={doctorSearch} onChange={event => setDoctorSearch(event.target.value)} />
            <button type="submit" className="back-button" disabled={doctorLoading}>Search</button>
            <button type="button" className="back-button" disabled={doctorLoading}
              onClick={() => { setDoctorSearch(""); loadDoctors(""); }}>Clear</button>
          </form>

          {doctorLoading && <p>Loading doctor records...</p>}
          {!doctorLoading && doctors.length === 0 && !doctorError && (
            <p>No doctor records found in the database.</p>
          )}

          {doctors.length > 0 && (
            <div className="doctor-table-wrap">
              <table className="doctor-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map(doctor => (
                    <tr key={doctor.user_id}>
                      <td>{doctor.user_id}</td>
                      <td>{doctor.name}</td>
                      <td>{doctor.email}</td>
                      <td>{doctor.phone || "—"}</td>
                      <td>{doctor.department_name || `ID: ${doctor.department_id ?? "Not assigned"}`}</td>
                      <td>{doctor.is_active ? "Active" : "Inactive"}</td>
                      <td>
                        <div className="doctor-row-actions">
                          <button type="button" className="back-button"
                            onClick={() => startEditDoctor(doctor)}>Edit</button>
                          <button type="button" className="back-button"
                            onClick={() => toggleDoctorStatus(doctor)}
                            disabled={doctorLoading}>
                            {doctor.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function loadBookingPatients(searchValue = bookingPatientSearch) {
    setBookingLoading(true); setBookingError("");
    try { const params = new URLSearchParams(); if (searchValue.trim()) params.set("search", searchValue.trim()); const response = await authorizedFetch(`${API_URL}/admin/reception/patients?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load patients."); setBookingPatients(Array.isArray(data) ? data : []); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message || "Unable to load patients."); } finally { setBookingLoading(false); }
  }
  async function loadBookingDepartments() {
    try { const response = await authorizedFetch(`${API_URL}/admin/departments`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load departments."); setBookingDepartments(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); }
  }
  async function loadBookingDoctors(departmentId = bookingForm.department_id) {
    setBookingDoctors([]); setBookingSlots([]); setBookingForm(v => ({ ...v, doctor_id: "", slot_id: "" }));
    try { const params = new URLSearchParams(); if (departmentId) params.set("department_id", departmentId); const response = await authorizedFetch(`${API_URL}/admin/reception/doctors?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load doctors."); setBookingDoctors(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); }
  }
  async function loadBookingSlots(doctorId = bookingForm.doctor_id, slotDate = bookingForm.slot_date) {
    setBookingSlots([]); setBookingForm(v => ({ ...v, slot_id: "" })); if (!doctorId || !slotDate) return; setBookingLoading(true); setBookingError("");
    try { const params = new URLSearchParams({ doctor_id: doctorId, slot_date: slotDate }); const response = await authorizedFetch(`${API_URL}/admin/reception/available-slots?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load available slots."); setBookingSlots(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); } finally { setBookingLoading(false); }
  }
  async function submitReceptionBooking(event) {
    event.preventDefault(); setBookingSaving(true); setBookingError(""); setBookingMessage(""); setBookingConfirmation(null);
    try { if (!bookingForm.patient_id || !bookingForm.doctor_id || !bookingForm.slot_id) throw new Error("Select a patient, doctor and available time slot."); const response = await authorizedFetch(`${API_URL}/admin/reception/appointments`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ patient_id: Number(bookingForm.patient_id), doctor_id: Number(bookingForm.doctor_id), slot_id: Number(bookingForm.slot_id) }) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to book appointment."); setBookingConfirmation(data); setBookingMessage(data.message || "Appointment booked successfully."); setBookingSlots(items => items.filter(item => String(item.slot_id) !== String(bookingForm.slot_id))); setBookingForm(v => ({ ...v, slot_id: "" })); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message || "Unable to book appointment."); } finally { setBookingSaving(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "booking") { loadBookingPatients(""); loadBookingDepartments(); loadBookingDoctors(""); } }, [currentUser, activeSection]);

  async function loadReceptionAppointments(search = receptionAppointmentSearch, status = receptionAppointmentStatus, dateValue = receptionAppointmentDate) {
    setReceptionAppointmentLoading(true); setReceptionAppointmentError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (status) params.set("status", status); if (dateValue) params.set("appointment_date", dateValue); const response = await authorizedFetch(`${API_URL}/admin/reception/appointments?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load appointments."); setReceptionAppointments(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionAppointmentError(error.message || "Unable to load appointments."); } finally { setReceptionAppointmentLoading(false); }
  }
  async function submitReceptionCancellation(event) {
    event.preventDefault(); if (!cancelAppointment) return; setCancelSaving(true); setReceptionAppointmentError(""); setReceptionAppointmentMessage("");
    try { const response = await authorizedFetch(`${API_URL}/admin/reception/appointments/${cancelAppointment.appointment_id}/cancel`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ cancellation_reason: cancelReason }) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to cancel appointment."); setReceptionAppointmentMessage(data.message || "Appointment cancelled."); setCancelAppointment(null); setCancelReason(""); await loadReceptionAppointments(); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionAppointmentError(error.message || "Unable to cancel appointment."); } finally { setCancelSaving(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "appointments") loadReceptionAppointments("", "", ""); }, [currentUser, activeSection]);

  async function loadReceptionCheckins(search = checkinSearch, dateValue = checkinDate) {
    setCheckinLoading(true); setCheckinError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (dateValue) params.set("appointment_date", dateValue); const response = await authorizedFetch(`${API_URL}/admin/reception/checkins?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load check-in list."); setCheckinRows(Array.isArray(data) ? data : []); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setCheckinError(error.message || "Unable to load check-in list."); } finally { setCheckinLoading(false); }
  }
  async function submitReceptionCheckin(appointmentId) {
    setCheckinSavingId(appointmentId); setCheckinError(""); setCheckinMessage("");
    try { const response = await authorizedFetch(`${API_URL}/admin/reception/checkins/${appointmentId}`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({}) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to check in patient."); setCheckinMessage(data.message || "Patient checked in successfully."); await loadReceptionCheckins(); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setCheckinError(error.message || "Unable to check in patient."); } finally { setCheckinSavingId(null); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "checkin") loadReceptionCheckins("", new Date().toISOString().slice(0, 10)); }, [currentUser, activeSection]);


  async function loadReceptionPatientHistory(search = receptionHistorySearch) {
    setReceptionHistoryLoading(true); setReceptionHistoryError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (receptionHistoryDoctor) params.set("doctor_id", receptionHistoryDoctor); if (receptionHistoryFrom) params.set("from_date", receptionHistoryFrom); if (receptionHistoryTo) params.set("to_date", receptionHistoryTo); const response = await authorizedFetch(`${API_URL}/admin/reception/patient-history?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load patient history."); const rows = Array.isArray(data.records) ? data.records : []; setReceptionHistoryRows(rows); setReceptionHistorySelected(current => current ? rows.find(item => item.appointment_id === current.appointment_id) || null : null); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionHistoryError(error.message || "Unable to load patient history."); } finally { setReceptionHistoryLoading(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "history") loadReceptionPatientHistory(""); }, [currentUser, activeSection]);

  function renderDashboardContent() {
    const role = currentUser?.role;
    const currentItem = menuItems.find(item => item.key === activeSection);

    if (activeSection === "overview") {
      return (
        <>
          <div className="section-heading">
            <div>
              <span className="eyebrow">{role?.toUpperCase()} WORKSPACE</span>
              <h2>{role} Dashboard</h2>
              <p className="dashboard-subtitle">{role === "Admin" ? "Live hospital overview from your PostgreSQL database." : "Select a section below to continue."}</p>
            </div>
            {role === "Admin" && (
              <button type="button" className="user-refresh-button"
                onClick={loadDashboardSummary} disabled={dashboardSummaryLoading}>
                {dashboardSummaryLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
            {role === "Doctor" && (
              <button type="button" className="user-refresh-button"
                onClick={loadDoctorDashboardSummary} disabled={doctorDashboardLoading}>
                {doctorDashboardLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
            {role === "Receptionist" && (
              <button type="button" className="user-refresh-button" onClick={loadReceptionDashboardSummary} disabled={receptionDashboardLoading}>
                {receptionDashboardLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
          </div>
          {role === "Doctor" && (
            <section className="dashboard-summary-section" aria-label="Doctor statistics">
              {doctorDashboardError && <p className="message user-alert user-alert-error" role="alert">{doctorDashboardError}</p>}
              <div className="user-stats-grid dashboard-summary-grid doctor-summary-grid">
                {[
                  { label: "My Patients", value: doctorDashboardSummary?.total_patients },
                  { label: "Total Appointments", value: doctorDashboardSummary?.total_appointments },
                  { label: "Today's Appointments", value: doctorDashboardSummary?.today_appointments },
                  { label: "Pending Appointments", value: doctorDashboardSummary?.pending_appointments },
                  { label: "Completed Appointments", value: doctorDashboardSummary?.completed_appointments }
                ].map(item => (
                  <div className="user-stat-card" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{doctorDashboardLoading && !doctorDashboardSummary ? "—" : (item.value ?? 0)}</strong>
                    <small>{doctorDashboardLoading && !doctorDashboardSummary ? "Loading database count" : "Your database records"}</small>
                  </div>
                ))}
              </div>
              {!doctorDashboardLoading && !doctorDashboardError && !doctorDashboardSummary && (
                <p className="dashboard-subtitle">Doctor statistics are not available yet. Use Refresh to try again.</p>
              )}
            </section>
          )}
          {role === "Receptionist" && (
            <section className="dashboard-summary-section" aria-label="Receptionist statistics">
              {receptionDashboardError && <p className="message user-alert user-alert-error" role="alert">{receptionDashboardError}</p>}
              <div className="user-stats-grid dashboard-summary-grid doctor-summary-grid">
                {[
                  { label: "Total Bookings", value: receptionDashboardSummary?.total_bookings },
                  { label: "Today's Bookings", value: receptionDashboardSummary?.today_bookings },
                  { label: "Patients Served", value: receptionDashboardSummary?.unique_patients },
                  { label: "Pending Appointments", value: receptionDashboardSummary?.pending_appointments },
                  { label: "Completed Appointments", value: receptionDashboardSummary?.completed_appointments }
                ].map(item => <div className="user-stat-card" key={item.label}><span>{item.label}</span><strong>{receptionDashboardLoading && !receptionDashboardSummary ? "—" : (item.value ?? 0)}</strong><small>{receptionDashboardLoading && !receptionDashboardSummary ? "Loading database count" : "Your recorded bookings"}</small></div>)}
              </div>
              {!receptionDashboardLoading && !receptionDashboardError && !receptionDashboardSummary && <p className="dashboard-subtitle">Receptionist statistics are not available yet. Use Refresh to try again.</p>}
            </section>
          )}
          {role === "Admin" && (
            <section className="dashboard-summary-section" aria-label="Hospital statistics">
              {dashboardSummaryError && <p className="message user-alert user-alert-error" role="alert">{dashboardSummaryError}</p>}
              <div className="user-stats-grid dashboard-summary-grid">
                {[
                  { label: "Total Users", value: dashboardSummary?.total_users },
                  { label: "Doctors", value: dashboardSummary?.total_doctors },
                  { label: "Patients", value: dashboardSummary?.total_patients },
                  { label: "Receptionists", value: dashboardSummary?.total_receptionists },
                  { label: "Departments", value: dashboardSummary?.total_departments },
                  { label: "Appointments", value: dashboardSummary?.total_appointments },
                  { label: "Active Users", value: dashboardSummary?.active_users },
                  { label: "Inactive Users", value: dashboardSummary?.inactive_users }
                ].map(item => (
                  <div className="user-stat-card" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{dashboardSummaryLoading && !dashboardSummary ? "—" : (item.value ?? 0)}</strong>
                    <small>{dashboardSummaryLoading && !dashboardSummary ? "Loading database count" : "Live database count"}</small>
                  </div>
                ))}
              </div>
              {!dashboardSummaryLoading && !dashboardSummaryError && !dashboardSummary && (
                <p className="dashboard-subtitle">Dashboard statistics are not available yet. Use Refresh to try again.</p>
              )}
            </section>
          )}
          <div className="dashboard-grid">
            {menuItems.filter(item => item.key !== "overview").map(item => (
              <button className="dashboard-card" key={item.key}
                onClick={() => setActiveSection(item.key)}>
                <span className="dashboard-card-icon">{item.icon}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
                <span className="card-link">Open section →</span>
              </button>
            ))}
          </div>
        </>
      );
    }

    if (activeSection === "profile" && role === "Doctor") {
      return (
        <div className="management-page doctor-profile-page">
          <div className="section-heading"><div><span className="eyebrow">ACCOUNT SETTINGS</span><h2>My Profile</h2><p>View your doctor account and update your contact details.</p></div></div>
          {doctorProfileLoading ? <div className="management-list-panel">Loading your profile...</div> : (
            <div className="management-form doctor-profile-form">
              <h3>Personal information</h3>
              {doctorProfileError && <div className="form-alert error">{doctorProfileError}</div>}
              {doctorProfileMessage && <div className="form-alert success">{doctorProfileMessage}</div>}
              <form onSubmit={saveDoctorProfile}>
                <div className="form-grid">
                  <label>Full name<input value={doctorProfileForm.name} onChange={e => setDoctorProfileForm(v => ({ ...v, name: e.target.value }))} maxLength={120} required /></label>
                  <label>Email address<input value={doctorProfile?.email || ""} readOnly /></label>
                  <label>Phone number<input value={doctorProfileForm.phone} onChange={e => setDoctorProfileForm(v => ({ ...v, phone: normalizePhone(e.target.value) }))} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" /></label>
                  <label>Department<input value={doctorProfile?.department_name || "Not assigned"} readOnly /></label>
                  <label>Role<input value={doctorProfile?.role || "Doctor"} readOnly /></label>
                  <label>User ID<input value={doctorProfile?.user_id ?? ""} readOnly /></label>
                </div>
                <div className="form-actions"><button type="submit" disabled={doctorProfileSaving}>{doctorProfileSaving ? "Saving..." : "Save changes"}</button></div>
              </form>
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "profile" && role === "Receptionist") {
      return <div className="dashboard-panel"><h2>My Profile</h2><p>Read-only account details. Only an administrator can edit receptionist information.</p>{receptionProfileLoading ? <p>Loading profile...</p> : receptionProfile?.error ? <div className="user-alert user-alert-error">{receptionProfile.error}</div> : <div className="profile-details"><p><strong>Name:</strong> {receptionProfile?.name || currentUser?.name}</p><p><strong>Email:</strong> {receptionProfile?.email || currentUser?.email}</p><p><strong>Phone:</strong> {receptionProfile?.phone || "Not recorded"}</p><p><strong>Employee ID:</strong> {receptionProfile?.employee_code || "Not assigned"}</p><p><strong>Department:</strong> {receptionProfile?.department_name || "Not assigned"}</p><p><strong>Joining date:</strong> {receptionProfile?.joining_date || "Not recorded"}</p><p><strong>User ID:</strong> {receptionProfile?.user_id || currentUser?.user_id}</p></div>}</div>;
    }

    if (role === "Patient" && activeSection === "booking") {
      return (
        <div className="management-page patient-booking-page">
          <div className="section-heading">
            <div><span className="eyebrow">PATIENT SERVICES</span><h2>Book Appointment</h2><p className="dashboard-subtitle">Choose a department, doctor, date and an available time slot.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientDepartments} disabled={patientBookingLoading}>↻ Refresh</button>
          </div>
          {patientBookingError && <div className="user-alert user-alert-error" role="alert">{patientBookingError}</div>}
          {patientBookingMessage && <div className="user-alert user-alert-success" role="status">{patientBookingMessage}</div>}
          {patientBookingConfirmation && (
            <div className="management-list-panel">
              <h3>Booking confirmation</h3>
              <p><strong>OP Number:</strong> {patientBookingConfirmation.op_number}</p>
              <p><strong>Doctor:</strong> {patientBookingConfirmation.doctor_name}</p>
              <p><strong>Date:</strong> {patientBookingConfirmation.appointment_date}</p>
              <p><strong>Time:</strong> {patientBookingConfirmation.start_time} – {patientBookingConfirmation.end_time}</p>
              <p><strong>Status:</strong> {patientBookingConfirmation.status}</p>
            </div>
          )}
          <form className="management-form" onSubmit={submitPatientBooking}>
            <div className="form-grid">
              <label>Department
                <select value={patientBookingForm.department_id} onChange={e => {
                  const value = e.target.value;
                  setPatientBookingForm(v => ({ ...v, department_id: value, doctor_id: "", slot_id: "" }));
                  setPatientDoctors([]); setPatientSlots([]); loadPatientDoctors(value);
                }} required>
                  <option value="">Select department</option>
                  {patientDepartments.map(item => <option key={item.department_id} value={item.department_id}>{item.department_name}</option>)}
                </select>
              </label>
              <label>Doctor
                <select value={patientBookingForm.doctor_id} onChange={e => {
                  const value = e.target.value;
                  setPatientBookingForm(v => ({ ...v, doctor_id: value, slot_id: "" }));
                  setPatientSlots([]);
                  // If the patient selected a date first, fetch slots as soon as a doctor is chosen.
                  if (value && patientBookingForm.slot_date) {
                    loadPatientSlots(value, patientBookingForm.slot_date);
                  }
                }} required disabled={!patientBookingForm.department_id}>
                  <option value="">Select doctor</option>
                  {patientDoctors.map(item => <option key={item.doctor_id} value={item.doctor_id}>{item.doctor_name}</option>)}
                </select>
              </label>
              <label>Appointment date
                <input type="date" min={new Date().toISOString().slice(0, 10)} value={patientBookingForm.slot_date}
                  onChange={e => {
                    const value = e.target.value;
                    setPatientBookingForm(v => ({ ...v, slot_date: value, slot_id: "" }));
                    setPatientSlots([]);
                    if (patientBookingForm.doctor_id && value) loadPatientSlots(patientBookingForm.doctor_id, value);
                  }} required disabled={!patientBookingForm.doctor_id} />
              </label>
            </div>
            <div className="patient-slot-section">
              <div className="patient-slot-heading">
                <div><span className="patient-step-label">STEP 04</span><h3>Available appointment times</h3><p>Select one available time slot to continue.</p></div>
                {patientBookingForm.doctor_id && patientBookingForm.slot_date && <button type="button" className="patient-reload-slots" onClick={() => loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date)} disabled={patientBookingLoading}>{patientBookingLoading ? "Checking..." : "↻ Refresh slots"}</button>}
              </div>
              {!patientBookingForm.doctor_id || !patientBookingForm.slot_date ? (
                <div className="patient-slot-empty"><span>◷</span><strong>Choose a doctor and date first</strong><p>Available appointment times will appear here.</p></div>
              ) : patientBookingLoading ? (
                <div className="patient-slot-empty"><span className="patient-loading-dot">◌</span><strong>Checking availability</strong><p>Fetching live slots from the hospital schedule...</p></div>
              ) : patientSlots.length === 0 ? (
                <div className="patient-slot-empty"><span>◷</span><strong>No available slots found</strong><p>There are no open slots for this doctor on this date. Try another date or refresh availability.</p></div>
              ) : (
                <div className="patient-slot-grid">{patientSlots.map(item => (
                  <label key={item.slot_id} className={`patient-slot-card ${String(patientBookingForm.slot_id) === String(item.slot_id) ? "selected" : ""}`}>
                    <input type="radio" name="patient-appointment-slot" value={item.slot_id} checked={String(patientBookingForm.slot_id) === String(item.slot_id)} onChange={e => setPatientBookingForm(v => ({ ...v, slot_id: e.target.value }))} />
                    <span className="patient-slot-check">✓</span><strong>{item.start_time}</strong><small>to {item.end_time}</small>
                  </label>
                ))}</div>
              )}
            </div>
            <div className="patient-booking-footer"><p><strong>Note:</strong> Your appointment is confirmed only after successful booking.</p><button type="submit" className="form-primary-button" disabled={patientBookingSaving || !patientBookingForm.slot_id}>{patientBookingSaving ? "Booking..." : "Confirm Appointment →"}</button></div>
          </form>
        </div>
      );
    }

    if (role === "Patient" && activeSection === "appointments") {
      return (
        <div className="management-page patient-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">PATIENT SERVICES</span><h2>My Appointments</h2><p className="dashboard-subtitle">Appointments associated with your patient account.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientAppointments} disabled={patientAppointmentsLoading}>↻ Refresh</button>
          </div>
          {patientAppointmentsError && <div className="user-alert user-alert-error" role="alert">{patientAppointmentsError}</div>}
          {patientAppointmentsLoading ? <div className="management-list-panel">Loading appointments...</div> :
            patientAppointments.length === 0 ? <div className="management-list-panel">No appointments found.</div> :
            <div className="management-list-panel patient-appointments-card">
              <p className="patient-total-count"><strong>Total appointments:</strong> {patientAppointments.length}</p>
              <div className="table-responsive"><table className="data-table patient-appointments-table">
                <thead><tr><th>OP Number</th><th>Doctor</th><th>Department</th><th>Date</th><th>Time</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{patientAppointments.map(item => <tr key={item.appointment_id}>
                  <td>{item.op_number || "—"}</td><td>{item.doctor_name}</td><td>{item.department_name || "—"}</td>
                  <td>{item.appointment_date}</td><td>{item.start_time} – {item.end_time}</td><td>{item.status}</td>
                  <td>{!["cancelled", "canceled", "completed"].includes(String(item.status || "").toLowerCase()) ?
                    <button type="button" className="back-button" onClick={() => { setPatientCancelId(item.appointment_id); setPatientCancelReason(""); setPatientAppointmentsError(""); }}>Cancel</button> : "—"}</td>
                </tr>)}</tbody>
              </table></div>
              {patientCancelId !== null && <form className="management-form" onSubmit={e => { e.preventDefault(); cancelPatientAppointment(patientCancelId); }}>
                <h3>Cancel appointment #{patientCancelId}</h3>
                <label>Reason for cancellation<textarea value={patientCancelReason} onChange={e => setPatientCancelReason(e.target.value)} minLength={3} maxLength={500} required /></label>
                <div className="form-actions">
                  <button type="submit" className="form-primary-button" disabled={patientCancelLoading}>{patientCancelLoading ? "Cancelling..." : "Confirm cancellation"}</button>
                  <button type="button" className="back-button" onClick={() => setPatientCancelId(null)}>Keep appointment</button>
                </div>
                <p className="dashboard-subtitle">Cancellation is permitted only at least one hour before the appointment.</p>
              </form>}
            </div>}
        </div>
      );
    }

    if (role === "Patient" && activeSection === "history") {
      return (
        <div className="management-page patient-history-page">
          <div className="section-heading"><div><span className="eyebrow">PATIENT RECORDS</span><h2>Medical History</h2><p className="dashboard-subtitle">Consultations and prescriptions recorded for your appointments.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientMedicalHistory} disabled={patientHistoryLoading}>↻ Refresh</button>
          </div>
          {patientHistoryError && <div className="user-alert user-alert-error" role="alert">{patientHistoryError}</div>}
          {patientHistoryLoading ? <div className="management-list-panel">Loading medical history...</div> :
            patientHistoryRecords.length === 0 ? <div className="management-list-panel">No medical history records found.</div> :
            patientHistoryRecords.map(record => <div className="management-list-panel patient-history-card" key={record.appointment_id}>
              <h3>{record.op_number || `Appointment #${record.appointment_id}`}</h3>
              <p><strong>Doctor:</strong> {record.doctor_name}</p>
              <p><strong>Date:</strong> {record.appointment_date} · {record.start_time} – {record.end_time}</p>
              <p><strong>Status:</strong> {record.status}</p>
              {record.has_consultation ? <>
                <p><strong>Symptoms:</strong> {record.symptoms || "Not recorded"}</p>
                <p><strong>Diagnosis:</strong> {record.diagnosis || "Not recorded"}</p>
                <p><strong>Treatment plan:</strong> {record.treatment_plan || "Not recorded"}</p>
                <p><strong>Consultation notes:</strong> {record.consultation_notes || "Not recorded"}</p>
                <p><strong>Follow-up date:</strong> {record.followup_date || "Not scheduled"}</p>
              </> : <p>Consultation details have not been recorded for this appointment.</p>}
              {(record.prescriptions || []).map(prescription => <div key={prescription.prescription_id}>
                <h4>Prescription · {prescription.prescribed_at ? new Date(prescription.prescribed_at).toLocaleString() : "Date not recorded"}</h4>
                <p><strong>Instructions:</strong> {prescription.instructions || "None"}</p>
                {(prescription.items || []).map((item, index) => <p key={index}>{item.medicine_name} — {item.dosage || "Dosage not recorded"}, {item.frequency || "Frequency not recorded"}, {item.duration || "Duration not recorded"}. {item.instructions || ""}</p>)}
              </div>)}
            </div>)}
        </div>
      );
    }

    if (activeSection === "profile" && role === "Patient") {
      return (
        <div className="management-page patient-profile-page">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PATIENT ACCOUNT</span>
              <h2>My Profile</h2>
              <p className="dashboard-subtitle">Manage your contact and personal details securely.</p>
            </div>
            <button type="button" className="user-refresh-button" onClick={loadMyPatientProfile} disabled={patientProfileLoading || patientProfileSaving}>
              {patientProfileLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </div>
          {patientProfileError && <div className="user-alert user-alert-error" role="alert">{patientProfileError}</div>}
          {patientProfileMessage && <div className="user-alert user-alert-success" role="status">{patientProfileMessage}</div>}
          {patientProfileLoading && !patientProfile ? (
            <div className="management-list-panel">Loading your profile...</div>
          ) : patientProfile ? (
            <div className="management-form patient-profile-form">
              <div className="patient-profile-form-heading">
                <div>
                  <h3>Personal information</h3>
                  <p className="dashboard-subtitle">Edit your name, email, phone number, address and gender.</p>
                </div>
                {!patientProfileEditing && (
                  <button type="button" className="user-refresh-button" onClick={() => {
                    setPatientProfileForm({ name: patientProfile.name || "", email: patientProfile.email || "", phone: patientProfile.phone || "", address: patientProfile.address || "", gender: patientProfile.gender || "" });
                    setPatientProfileMessage("");
                    setPatientProfileEditing(true);
                  }}>Edit profile</button>
                )}
              </div>
              <form onSubmit={saveMyPatientProfile}>
                <div className="form-grid">
                  <label>Full name
                    <input value={patientProfileEditing ? patientProfileForm.name : (patientProfile.name || "")} onChange={e => setPatientProfileForm(v => ({ ...v, name: e.target.value }))} readOnly={!patientProfileEditing} required maxLength={120} />
                  </label>
                  <label>Email address
                    <input type="email" value={patientProfileEditing ? patientProfileForm.email : (patientProfile.email || "")} onChange={e => setPatientProfileForm(v => ({ ...v, email: e.target.value }))} readOnly={!patientProfileEditing} required />
                  </label>
                  <label>Phone number
                    <input type="tel" value={patientProfileEditing ? patientProfileForm.phone : (patientProfile.phone || "")} onChange={e => setPatientProfileForm(v => ({ ...v, phone: e.target.value }))} readOnly={!patientProfileEditing} maxLength={30} placeholder="Enter phone number" />
                  </label>
                  <label>Patient ID<input value={patientProfile.patient_id ?? ""} readOnly /></label>
                  <label>User ID<input value={patientProfile.user_id ?? ""} readOnly /></label>
                  <label>Date of birth<input value={patientProfile.date_of_birth || "Not recorded"} readOnly /></label>
                  <label>Gender
                    <select value={patientProfileEditing ? patientProfileForm.gender : (patientProfile.gender || "")} onChange={e => setPatientProfileForm(v => ({ ...v, gender: e.target.value }))} disabled={!patientProfileEditing}>
                      <option value="">Select gender</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </label>
                  <label>Blood group<input value={patientProfile.blood_group || "Not recorded"} readOnly /></label>
                  <label>Account status<input value={patientProfile.is_active ? "Active" : "Inactive"} readOnly /></label>
                  <label className="patient-profile-address">Address
                    <textarea value={patientProfileEditing ? patientProfileForm.address : (patientProfile.address || "")} onChange={e => setPatientProfileForm(v => ({ ...v, address: e.target.value }))} readOnly={!patientProfileEditing} rows={3} placeholder="Enter your address" />
                  </label>
                </div>
                {patientProfileEditing && (
                  <div className="form-actions">
                    <button type="submit" disabled={patientProfileSaving}>{patientProfileSaving ? "Saving..." : "Save changes"}</button>
                    <button type="button" className="back-button" disabled={patientProfileSaving} onClick={() => {
                      setPatientProfileForm({ name: patientProfile.name || "", email: patientProfile.email || "", phone: patientProfile.phone || "", address: patientProfile.address || "", gender: patientProfile.gender || "" });
                      setPatientProfileEditing(false);
                      setPatientProfileError("");
                    }}>Cancel</button>
                  </div>
                )}
              </form>
              <p className="dashboard-subtitle">Patient ID, User ID, date of birth, blood group and account status are protected fields.</p>
            </div>
          ) : !patientProfileLoading && !patientProfileError ? (
            <div className="management-list-panel">No patient profile record was returned for this account.</div>
          ) : null}
        </div>
      );
    }

    if (activeSection === "profile") {
      return (
        <div className="dashboard-panel"><h2>My Profile</h2><div className="profile-details">
          <p><strong>Name:</strong> {currentUser?.name}</p><p><strong>Email:</strong> {currentUser?.email}</p>
          <p><strong>Role:</strong> {currentUser?.role}</p><p><strong>User ID:</strong> {currentUser?.user_id}</p>
        </div></div>
      );
    }

    if (role === "Admin" && activeSection === "users") {
      return renderUserManagement();
    }

    if (role === "Admin" && activeSection === "doctors") {
      return renderDoctorManagement();
    }

    if (role === "Admin" && activeSection === "patients") {
      return renderPatientManagement();
    }

    if (role === "Admin" && activeSection === "receptionists") {
      return renderReceptionistManagement();
    }

    if (role === "Admin" && activeSection === "departments") {
      return (
        <div className="management-page">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ADMINISTRATION</span>
              <h2>Department Management</h2>
              <p className="dashboard-subtitle">Create, update and manage hospital departments stored in the database.</p>
            </div>
            <button type="button" className="user-refresh-button" onClick={() => loadDepartments()} disabled={departmentLoading}>
              {departmentLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </div>

          {departmentMessage && <p className="message user-alert user-alert-success" role="status">{departmentMessage}</p>}
          {departmentError && <p className="message user-alert user-alert-error" role="alert">{departmentError}</p>}

          <form className="management-form department-form" onSubmit={saveDepartment}>
            <h3>{editingDepartmentId ? "Edit Department" : "Add Department"}</h3>
            <div className="form-grid">
              <label>Department Name
                <input type="text" required minLength="2" maxLength="100" value={departmentForm.department_name}
                  onChange={event => setDepartmentForm({ ...departmentForm, department_name: event.target.value })}
                  placeholder="Enter department name" />
              </label>
              <label>Description
                <input type="text" value={departmentForm.description}
                  onChange={event => setDepartmentForm({ ...departmentForm, description: event.target.value })}
                  placeholder="Optional description" />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" disabled={departmentLoading}>{departmentLoading ? "Saving..." : editingDepartmentId ? "Update Department" : "Add Department"}</button>
              {editingDepartmentId && <button type="button" className="back-button" onClick={resetDepartmentForm}>Cancel Edit</button>}
            </div>
          </form>

          <div className="management-list-panel">
            <div className="section-heading">
              <div><h3>Department Directory</h3><p className="dashboard-subtitle">{departments.length} department(s) returned by the database.</p></div>
            </div>
            <div className="management-search-row">
              <input type="search" value={departmentSearch} onChange={event => setDepartmentSearch(event.target.value)}
                placeholder="Search department name" aria-label="Search departments" />
              <button type="button" onClick={() => loadDepartments()} disabled={departmentLoading}>Search</button>
              <button type="button" className="back-button" onClick={() => { setDepartmentSearch(""); loadDepartments(""); }} disabled={departmentLoading}>Clear</button>
            </div>
            {departmentLoading && departments.length === 0 ? <p>Loading departments...</p> : departments.length === 0 ? (
              <div className="empty-state"><h3>No departments found</h3><p>No department records were returned. Add a department using the form above.</p></div>
            ) : (
              <div className="table-responsive"><table className="management-table">
                <thead><tr><th>ID</th><th>Department</th><th>Description</th><th>Doctors</th><th>Actions</th></tr></thead>
                <tbody>{departments.map(department => (
                  <tr key={department.department_id}>
                    <td>{department.department_id}</td><td><strong>{department.department_name}</strong></td>
                    <td>{department.description || "—"}</td><td>{department.doctor_count ?? 0}</td>
                    <td><div className="table-actions">
                      <button type="button" onClick={() => editDepartment(department)}>Edit</button>
                      <button type="button" className="danger-button" onClick={() => deleteDepartment(department)} disabled={departmentLoading}>Delete</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "appointments") {
      return (
        <div className="doctor-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL WORKSPACE</span><h2>My Appointments</h2><p className="dashboard-subtitle">View appointments assigned to your doctor account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadMyDoctorAppointments()} disabled={myAppointmentLoading}>{myAppointmentLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {myAppointmentError && <div className="user-alert user-alert-error" role="alert">{myAppointmentError}</div>}
          <section className="doctor-appointments-card">
            <form className="doctor-appointment-filters" onSubmit={event => { event.preventDefault(); loadMyDoctorAppointments(); }}>
              <input type="search" value={myAppointmentSearch} onChange={event => setMyAppointmentSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID" aria-label="Search appointments" />
              <select value={myAppointmentStatus} onChange={event => setMyAppointmentStatus(event.target.value)} aria-label="Filter appointment status"><option value="all">All statuses</option><option value="Pending">Pending</option><option value="Booked">Booked</option><option value="Confirmed">Confirmed</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select>
              <input type="date" value={myAppointmentDate} onChange={event => setMyAppointmentDate(event.target.value)} aria-label="Filter appointment date" />
              <button type="submit" className="user-primary-button" disabled={myAppointmentLoading}>Apply</button>
              <button type="button" className="user-secondary-button" disabled={myAppointmentLoading} onClick={() => { setMyAppointmentSearch(""); setMyAppointmentStatus("all"); setMyAppointmentDate(""); loadMyDoctorAppointments("", "all", ""); }}>Clear</button>
            </form>
            <div className="doctor-appointments-heading"><div><h3>Assigned appointments</h3><p>{myAppointments.length} record(s) returned from the database.</p></div><span>{myAppointments.length} records</span></div>
            <div className="doctor-appointments-table-wrap"><table className="doctor-appointments-table"><thead><tr><th>APPOINTMENT</th><th>PATIENT</th><th>OP NUMBER</th><th>DATE</th><th>TIME</th><th>STATUS</th></tr></thead><tbody>
              {myAppointmentLoading && myAppointments.length === 0 ? <tr><td colSpan="6">Loading your appointments...</td></tr> : myAppointments.length === 0 ? <tr><td colSpan="6"><div className="doctor-appointments-empty"><strong>No appointments found</strong><p>No appointment records match your account and selected filters.</p></div></td></tr> : myAppointments.map(item => <tr key={item.appointment_id}><td><strong>APT-{item.appointment_id}</strong></td><td><strong>{item.patient_name}</strong><small>Patient ID: {item.patient_id}{item.patient_phone ? ` · ${item.patient_phone}` : ""}</small></td><td>{item.op_number || "—"}</td><td>{item.appointment_date || "—"}</td><td>{item.start_time || "—"}{item.end_time ? ` – ${item.end_time}` : ""}</td><td><span className={`appointment-status-pill ${String(item.status || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{item.status || "Unknown"}</span></td></tr>)}
            </tbody></table></div>
          </section>
        </div>
      );
    }


    if (role === "Doctor" && activeSection === "history") {
      return (
        <div className="doctor-history-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL RECORDS</span><h2>Patient History</h2><p className="dashboard-subtitle">View patient details and consultation records from appointments assigned to your account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorPatientHistory()} disabled={doctorHistoryLoading}>{doctorHistoryLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {doctorHistoryError && <div className="user-alert user-alert-error" role="alert">{doctorHistoryError}</div>}
          <section className="doctor-history-card">
            <form className="doctor-history-search" onSubmit={event => { event.preventDefault(); loadDoctorPatientHistory(); }}><input type="search" value={doctorHistorySearch} onChange={event => setDoctorHistorySearch(event.target.value)} placeholder="Search patient name, patient ID or OP number" aria-label="Search patient history"/><button type="submit" className="user-primary-button" disabled={doctorHistoryLoading}>Search</button><button type="button" className="user-secondary-button" disabled={doctorHistoryLoading} onClick={() => { setDoctorHistorySearch(""); setSelectedHistoryRecord(null); loadDoctorPatientHistory(""); }}>Clear</button></form>
            <div className="doctor-history-layout">
              <div className="doctor-history-list"><div className="doctor-appointments-heading"><div><h3>My patients</h3><p>{doctorHistoryRecords.length} appointment history record(s) found.</p></div><span>{doctorHistoryRecords.length} records</span></div>
                {doctorHistoryLoading && doctorHistoryRecords.length === 0 ? <p className="doctor-history-empty">Loading patient history...</p> : doctorHistoryRecords.length === 0 ? <p className="doctor-history-empty">No patient history records found for your appointments.</p> : doctorHistoryRecords.map(item => <button type="button" key={item.appointment_id} className={`doctor-history-row ${selectedHistoryRecord?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => setSelectedHistoryRecord(item)}><span className="doctor-history-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span className="doctor-history-row-main"><strong>{item.patient_name}</strong><small>Patient #{item.patient_id} · {item.op_number || "No OP number"}</small><small>{item.appointment_date || "Date unavailable"} · {item.status || "Unknown status"}</small></span><span className="doctor-history-arrow">›</span></button>)}
              </div>
              <div className="doctor-history-detail">
                {!selectedHistoryRecord ? <div className="doctor-history-empty"><strong>Select a patient record</strong><p>Choose a patient from the list to view available details and consultation history.</p></div> : <><div className="doctor-history-detail-heading"><div><span className="eyebrow">PATIENT RECORD</span><h3>{selectedHistoryRecord.patient_name}</h3><p>Patient ID: {selectedHistoryRecord.patient_id} · {selectedHistoryRecord.op_number || "No OP number"}</p></div><span className="appointment-status-pill">{selectedHistoryRecord.status || "Unknown"}</span></div><div className="doctor-history-facts"><div><small>Date of birth</small><strong>{selectedHistoryRecord.date_of_birth || "Not recorded"}</strong></div><div><small>Gender</small><strong>{selectedHistoryRecord.gender || "Not recorded"}</strong></div><div><small>Blood group</small><strong>{selectedHistoryRecord.blood_group || "Not recorded"}</strong></div><div><small>Phone</small><strong>{selectedHistoryRecord.patient_phone || "Not recorded"}</strong></div><div><small>Appointment date</small><strong>{selectedHistoryRecord.appointment_date || "Not recorded"}</strong></div><div><small>Appointment time</small><strong>{selectedHistoryRecord.start_time || "Not recorded"}</strong></div></div><div className="doctor-history-clinical"><h4>Consultation details</h4>{!selectedHistoryRecord.has_consultation ? <p>No consultation has been recorded for this appointment.</p> : <><div><small>Symptoms</small><p>{selectedHistoryRecord.symptoms || "Not recorded"}</p></div><div><small>Diagnosis</small><p>{selectedHistoryRecord.diagnosis || "Not recorded"}</p></div><div><small>Treatment plan</small><p>{selectedHistoryRecord.treatment_plan || "Not recorded"}</p></div><div><small>Consultation notes</small><p>{selectedHistoryRecord.consultation_notes || "Not recorded"}</p></div><div><small>Follow-up date</small><p>{selectedHistoryRecord.followup_date || "Not scheduled"}</p></div></>}</div></>}
              </div>
            </div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "schedules") {
      const activeDoctors = doctors.filter(item => item.is_active);
      return (
        <div className="schedule-management-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL OPERATIONS</span><h2>Doctor Schedule Management</h2><p className="dashboard-subtitle">Configure weekly consultation hours for active doctors.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorSchedules()} disabled={scheduleLoading}>{scheduleLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {scheduleError && <div className="user-alert user-alert-error" role="alert">{scheduleError}</div>}
          {scheduleMessage && <div className="user-alert user-alert-success" role="status">{scheduleMessage}</div>}
          <form className="schedule-form" onSubmit={saveSchedule}>
            <div className="schedule-form-heading"><div><h3>{editingScheduleId ? "Edit Doctor Schedule" : "Create Doctor Schedule"}</h3><p>Set the weekly day, consultation hours and appointment slot length.</p></div><span className="schedule-form-icon">◷</span></div>
            <div className="schedule-form-grid">
              <label>Doctor<select required value={scheduleForm.doctor_id} disabled={Boolean(editingScheduleId)} onChange={e => setScheduleForm({ ...scheduleForm, doctor_id: e.target.value })}><option value="">Select a doctor</option>{activeDoctors.map(d => <option key={d.user_id} value={d.user_id}>{d.name} · {d.department_name || "No department"}</option>)}</select></label>
              <label>Working Day<select value={scheduleForm.working_day} onChange={e => setScheduleForm({ ...scheduleForm, working_day: e.target.value })}>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day => <option key={day}>{day}</option>)}</select></label>
              <label>Start Time<input type="time" required value={scheduleForm.start_time} onChange={e => setScheduleForm({ ...scheduleForm, start_time: e.target.value })}/></label>
              <label>End Time<input type="time" required value={scheduleForm.end_time} onChange={e => setScheduleForm({ ...scheduleForm, end_time: e.target.value })}/></label>
              <label>Slot Duration<select value={scheduleForm.slot_duration} onChange={e => setScheduleForm({ ...scheduleForm, slot_duration: Number(e.target.value) })}>{[10,15,20,30,45,60].map(n => <option key={n} value={n}>{n} minutes</option>)}</select></label>
            </div>
            <div className="schedule-form-actions"><button type="submit" className="user-primary-button" disabled={scheduleLoading || (!editingScheduleId && activeDoctors.length === 0)}>{scheduleLoading ? "Saving..." : editingScheduleId ? "Update Schedule" : "Add Schedule"}</button>{editingScheduleId && <button type="button" className="user-secondary-button" onClick={resetScheduleForm}>Cancel</button>}</div>
            {!editingScheduleId && activeDoctors.length === 0 && <p className="schedule-help">No active doctors are available. Add or activate a doctor first.</p>}
          </form>
          <section className="schedule-directory-card"><div className="schedule-directory-heading"><div><h3>Weekly Doctor Schedules</h3><p>{doctorSchedules.length} schedule(s) returned from PostgreSQL.</p></div><span className="schedule-count">{doctorSchedules.length} records</span></div>
            <form className="schedule-search-row" onSubmit={e => { e.preventDefault(); loadDoctorSchedules(); }}><input type="search" value={scheduleSearch} onChange={e => setScheduleSearch(e.target.value)} placeholder="Search doctor name or email"/><button type="submit" className="user-primary-button" disabled={scheduleLoading}>Search</button><button type="button" className="user-secondary-button" disabled={scheduleLoading} onClick={() => { setScheduleSearch(""); loadDoctorSchedules(""); }}>Clear</button></form>
            <div className="schedule-table-wrap"><table className="schedule-table"><thead><tr><th>DOCTOR</th><th>DEPARTMENT</th><th>WORKING DAY</th><th>CONSULTATION HOURS</th><th>SLOT LENGTH</th><th>ACTIONS</th></tr></thead><tbody>{scheduleLoading && doctorSchedules.length === 0 ? <tr><td colSpan="6">Loading schedules...</td></tr> : doctorSchedules.length === 0 ? <tr><td colSpan="6"><div className="schedule-empty"><strong>No schedules found</strong><p>There are no matching schedule records in the database.</p></div></td></tr> : doctorSchedules.map(item => <tr key={item.schedule_id}><td><strong>{item.doctor_name}</strong><small>{item.doctor_email}</small></td><td>{item.department_name || "—"}</td><td><span className="schedule-day-pill">{item.working_day}</span></td><td>{item.start_time} – {item.end_time}</td><td>{item.slot_duration} min</td><td><div className="schedule-actions"><button type="button" onClick={() => editSchedule(item)}>Edit</button><button type="button" className="danger-button" disabled={scheduleLoading} onClick={() => deleteSchedule(item)}>Delete</button></div></td></tr>)}</tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "availability") {
      return (
        <div className="doctor-availability-page">
          <div className="section-heading"><div><span className="eyebrow">DOCTOR PORTAL</span><h2>My Availability</h2><p className="dashboard-subtitle">Publish date-specific appointment slots directly. No administrator approval is required.</p></div><button type="button" className="user-refresh-button" onClick={() => { loadMyDoctorSchedules(); loadMyDateSlots(); }} disabled={myScheduleLoading}>↻ Refresh</button></div>
          {myScheduleError && <div className="user-alert user-alert-error" role="alert">{myScheduleError}</div>}
          {availabilityMessage && <div className="user-alert user-alert-success" role="status">{availabilityMessage}</div>}
          <section className="doctor-availability-card"><div className="doctor-availability-heading"><div><h3>Publish available hours</h3><p>Slots become bookable by reception immediately after publishing.</p></div></div>
            <form className="carepoint-availability-form" onSubmit={publishMyAvailability}>
              <label>Available date<input type="date" min={new Date().toISOString().slice(0,10)} value={availabilityForm.slot_date} onChange={e => {setAvailabilityForm(v => ({...v,slot_date:e.target.value})); loadMyDateSlots(e.target.value);}} required /></label>
              <label>Start time<input type="time" value={availabilityForm.start_time} onChange={e => setAvailabilityForm(v => ({...v,start_time:e.target.value}))} required /></label>
              <label>End time<input type="time" value={availabilityForm.end_time} onChange={e => setAvailabilityForm(v => ({...v,end_time:e.target.value}))} required /></label>
              <label>Slot duration<select value={availabilityForm.slot_duration} onChange={e => setAvailabilityForm(v => ({...v,slot_duration:e.target.value}))}><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label>
              <button className="user-primary-button" type="submit" disabled={availabilitySaving}>{availabilitySaving ? "Publishing..." : "Publish availability"}</button>
            </form>
          </section>
          <section className="doctor-availability-card"><div className="doctor-availability-heading"><div><h3>Slots for selected date</h3><p>Booked and blocked slots are not available for new bookings.</p></div><span className="schedule-count">{availabilitySlots.filter(x => x.is_available).length} available</span></div>
            <div className="carepoint-slot-list">{availabilitySlots.length === 0 ? <p className="doctor-availability-empty">No slots published for this date.</p> : availabilitySlots.map(slot => <span key={slot.slot_id} className={`carepoint-slot-pill ${slot.is_available ? "is-open" : "is-closed"}`}>{slot.start_time}–{slot.end_time} · {slot.is_available ? "Available" : "Booked / blocked"}</span>)}</div>
          </section>
          <section className="doctor-availability-card carepoint-emergency-card"><div className="doctor-availability-heading"><div><h3>Emergency leave</h3><p>Required reason. The system will transfer affected appointments to a free same-department doctor at the same time. If none exists, the appointment is cancelled and the patient receives a rescheduling message.</p></div></div>
            <form className="carepoint-availability-form" onSubmit={submitEmergencyLeave}><label>From date<input type="date" min={new Date().toISOString().slice(0,10)} value={emergencyForm.from_date} onChange={e => setEmergencyForm(v => ({...v,from_date:e.target.value,to_date:v.to_date && v.to_date < e.target.value ? e.target.value : v.to_date}))} required /></label><label>To date<input type="date" min={emergencyForm.from_date} value={emergencyForm.to_date} onChange={e => setEmergencyForm(v => ({...v,to_date:e.target.value}))} required /></label><label>From time (optional)<input type="time" value={emergencyForm.from_time} onChange={e => setEmergencyForm(v => ({...v,from_time:e.target.value}))} /></label><label>To time (optional)<input type="time" value={emergencyForm.to_time} onChange={e => setEmergencyForm(v => ({...v,to_time:e.target.value}))} /></label><p className="carepoint-wide-field">Leave both times empty for full-day leave. For partial-day leave, enter both times.</p><label className="carepoint-wide-field">Emergency reason<textarea rows="3" minLength="5" maxLength="1000" value={emergencyForm.reason} onChange={e => setEmergencyForm(v => ({...v,reason:e.target.value}))} placeholder="Explain the emergency reason" required /></label><button className="user-primary-button" type="submit" disabled={emergencySaving || emergencyForm.reason.trim().length < 5 || Boolean(emergencyForm.from_time) !== Boolean(emergencyForm.to_time) || (emergencyForm.from_time && emergencyForm.to_time <= emergencyForm.from_time)}>{emergencySaving ? "Processing..." : "Submit emergency leave"}</button></form>
            {emergencyResult && <div className="user-alert user-alert-success"><strong>Emergency leave processed.</strong><p>Reassigned: {emergencyResult.reassigned_count} · Cancelled: {emergencyResult.cancelled_count}</p>{(emergencyResult.cancelled || []).map(item => <p key={item.appointment_id}>{item.op_number}: {item.patient_message}</p>)}</div>}
          </section>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "consultations") {
      return (
        <div className="doctor-consultations-page">
          <div className="section-heading"><div><span className="eyebrow">DOCTOR PORTAL</span><h2>Consultations</h2><p className="dashboard-subtitle">Create and update consultation records for appointments assigned to you.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorConsultations()} disabled={consultationLoading}>{consultationLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {consultationError && <div className="user-alert user-alert-error" role="alert">{consultationError}</div>}{consultationMessage && <div className="user-alert user-alert-success" role="status">{consultationMessage}</div>}
          <section className="doctor-consultation-card"><div className="doctor-consultation-card-heading"><div><h3>Assigned Appointments</h3><p>Select an appointment to enter or update its consultation.</p></div><span>{doctorConsultations.length} records</span></div>
            <form className="doctor-consultation-search" onSubmit={e => {e.preventDefault(); loadDoctorConsultations();}}><input type="search" value={consultationSearch} onChange={e => setConsultationSearch(e.target.value)} placeholder="Search patient, OP number or appointment ID"/><button className="user-primary-button" type="submit" disabled={consultationLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => {setConsultationSearch(""); loadDoctorConsultations("");}}>Clear</button></form>
            <div className="doctor-consultation-list">{consultationLoading && doctorConsultations.length === 0 ? <p className="doctor-consultation-empty">Loading assigned appointments...</p> : doctorConsultations.length === 0 ? <p className="doctor-consultation-empty">No appointments are assigned to your account.</p> : doctorConsultations.map(item => <button type="button" key={item.appointment_id} className={`doctor-consultation-item ${selectedConsultation?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => chooseConsultation(item)}><span className="doctor-consultation-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span><strong>{item.patient_name}</strong><small>{item.op_number || `APT-${item.appointment_id}`} · {item.appointment_date || "Date unavailable"}</small><small>{item.diagnosis ? `Diagnosis: ${item.diagnosis}` : "Consultation not recorded"}</small></span><span className="doctor-consultation-select">{selectedConsultation?.appointment_id === item.appointment_id ? "Selected" : "Open"}</span></button>)}</div>
          </section>
          {selectedConsultation && <form className="doctor-consultation-editor" onSubmit={saveDoctorConsultation}><div><span className="eyebrow">CONSULTATION RECORD</span><h3>{selectedConsultation.patient_name}</h3><p>Patient ID: {selectedConsultation.patient_id} · {selectedConsultation.op_number || `APT-${selectedConsultation.appointment_id}`} · {selectedConsultation.appointment_date}</p></div>
            <div className="doctor-consultation-fields"><label>Symptoms<textarea rows="3" value={consultationForm.symptoms} onChange={e => setConsultationForm({...consultationForm,symptoms:e.target.value})} placeholder="Record patient-reported symptoms"/></label><label>Diagnosis<textarea rows="3" value={consultationForm.diagnosis} onChange={e => setConsultationForm({...consultationForm,diagnosis:e.target.value})} placeholder="Enter clinical diagnosis"/></label><label>Treatment Plan<textarea rows="3" value={consultationForm.treatment_plan} onChange={e => setConsultationForm({...consultationForm,treatment_plan:e.target.value})} placeholder="Enter treatment and recommendations"/></label><label>Consultation Notes<textarea rows="3" value={consultationForm.consultation_notes} onChange={e => setConsultationForm({...consultationForm,consultation_notes:e.target.value})} placeholder="Additional consultation notes"/></label><label>Follow-up Date<input type="date" value={consultationForm.followup_date} onChange={e => setConsultationForm({...consultationForm,followup_date:e.target.value})}/></label></div>
            <div className="doctor-consultation-actions"><button className="user-primary-button" type="submit" disabled={consultationSaving}>{consultationSaving ? "Saving..." : selectedConsultation.consultation_id ? "Update Consultation" : "Save Consultation"}</button><button className="user-secondary-button" type="button" onClick={() => {setSelectedConsultation(null);setConsultationForm({symptoms:"",diagnosis:"",treatment_plan:"",consultation_notes:"",followup_date:""});}}>Close</button></div>
          </form>}
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "leaves") {
      return (
        <div className="doctor-leave-page">
          <div className="section-heading"><div><span className="eyebrow">STAFF SELF-SERVICE</span><h2>Apply for Leave</h2><p className="dashboard-subtitle">Submit leave dates and track the review status of your requests.</p></div><button type="button" className="user-refresh-button" onClick={loadMyDoctorLeaves} disabled={doctorLeaveLoading}>{doctorLeaveLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {doctorLeaveError && <div className="user-alert user-alert-error" role="alert">{doctorLeaveError}</div>}
          {doctorLeaveMessage && <div className="user-alert user-alert-success" role="status">{doctorLeaveMessage}</div>}
          <div className="doctor-leave-stats">
            <article><small>Total Requests</small><strong>{doctorLeaves.length}</strong></article>
            <article><small>Pending</small><strong>{doctorLeaveCounts.pending || 0}</strong></article>
            <article><small>Approved</small><strong>{doctorLeaveCounts.approved || 0}</strong></article>
            <article><small>Rejected</small><strong>{doctorLeaveCounts.rejected || 0}</strong></article>
          </div>
          <form className="doctor-leave-form" onSubmit={submitDoctorLeave}>
            <div><span className="eyebrow">NEW REQUEST</span><h3>Leave Details</h3><p>Leave both times empty for full-day leave. Enter both times for partial-day leave. Requests follow the existing review workflow.</p></div>
            <div className="doctor-leave-fields">
              <label>From Date<input type="date" required min={new Date().toISOString().slice(0,10)} value={doctorLeaveForm.from_date} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, from_date: e.target.value })}/></label>
              <label>To Date<input type="date" required min={doctorLeaveForm.from_date || new Date().toISOString().slice(0,10)} value={doctorLeaveForm.to_date} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, to_date: e.target.value })}/></label>
              <label>From Time (optional)<input type="time" value={doctorLeaveForm.from_time} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, from_time: e.target.value })}/></label>
              <label>To Time (optional)<input type="time" value={doctorLeaveForm.to_time} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, to_time: e.target.value })}/></label>
              <label className="doctor-leave-reason">Reason<textarea required minLength="5" maxLength="1000" rows="3" value={doctorLeaveForm.reason} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, reason: e.target.value })} placeholder="Enter the reason for your leave"/></label>
            </div>
            <button type="submit" className="user-primary-button" disabled={doctorLeaveSaving}>{doctorLeaveSaving ? "Submitting..." : "Submit Leave Request"}</button>
          </form>
          <section className="doctor-leave-list"><div className="doctor-leave-list-heading"><div><h3>My Leave Requests</h3><p>Only requests submitted by your account are shown.</p></div><span>{doctorLeaves.length} records</span></div>
            <div className="doctor-leave-table-wrap"><table><thead><tr><th>DATE / TIME RANGE</th><th>REASON</th><th>STATUS</th><th>REVIEWED BY</th><th>ACTION</th></tr></thead><tbody>
              {doctorLeaveLoading && doctorLeaves.length === 0 ? <tr><td colSpan="5">Loading your leave requests...</td></tr> : doctorLeaves.length === 0 ? <tr><td colSpan="5"><div className="doctor-leave-empty"><strong>No leave requests yet</strong><p>Your submitted leave requests will appear here.</p></div></td></tr> : doctorLeaves.map(item => <tr key={item.leave_id}><td><strong>{item.from_date}</strong><small>to {item.to_date}</small><small>{item.from_time && item.to_time ? `${item.from_time}–${item.to_time}` : "Full day"}</small></td><td>{item.reason}</td><td><span className={`leave-status-pill ${String(item.status || "").toLowerCase()}`}>{item.status}</span></td><td>{item.approved_by || "Awaiting review"}</td><td>{String(item.status || "").toLowerCase() === "pending" ? <button type="button" className="leave-reject-button" disabled={doctorLeaveLoading} onClick={() => cancelDoctorLeave(item.leave_id)}>Cancel</button> : <span className="doctor-leave-reviewed">—</span>}</td></tr>)}
            </tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "leaves") {
      return (
        <div className="leave-management-page">
          <div className="section-heading leave-page-heading">
            <div><span className="eyebrow">STAFF ADMINISTRATION</span><h2>Leave Management</h2><p className="dashboard-subtitle">Review staff leave requests from the hospital database.</p></div>
            <button type="button" className="user-refresh-button" onClick={() => loadAdminLeaves()} disabled={leaveLoading}>{leaveLoading ? "Loading..." : "↻ Refresh"}</button>
          </div>
          {leaveError && <div className="user-alert user-alert-error">{leaveError}</div>}
          {leaveMessage && <div className="user-alert user-alert-success">{leaveMessage}</div>}
          <div className="leave-stats-grid">
            <article className="leave-stat-card"><span className="leave-stat-icon">▦</span><div><small>Total Requests</small><strong>{leaveTotal}</strong><em>Database records</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon pending">◷</span><div><small>Pending</small><strong>{leaveCounts.pending || 0}</strong><em>Awaiting review</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon approved">✓</span><div><small>Approved</small><strong>{leaveCounts.approved || 0}</strong><em>Approved requests</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon rejected">×</span><div><small>Rejected</small><strong>{leaveCounts.rejected || 0}</strong><em>Rejected requests</em></div></article>
          </div>
          <section className="leave-directory-card">
            <div className="leave-directory-heading"><div><h3>Staff Leave Requests</h3><p>Search and review actual leave records.</p></div><span className="leave-record-count">{adminLeaves.length} records shown</span></div>
            <form className="leave-filter-bar" onSubmit={event => { event.preventDefault(); loadAdminLeaves(); }}>
              <input type="search" value={leaveSearch} onChange={event => setLeaveSearch(event.target.value)} placeholder="Search staff name, role or reason" aria-label="Search leave requests" />
              <select value={leaveStatusFilter} onChange={event => setLeaveStatusFilter(event.target.value)} aria-label="Filter leave status"><option value="all">All statuses</option><option value="Pending">Pending</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option></select>
              <button type="submit" className="user-primary-button" disabled={leaveLoading}>Apply</button>
              <button type="button" className="user-secondary-button" disabled={leaveLoading} onClick={() => { setLeaveSearch(""); setLeaveStatusFilter("all"); loadAdminLeaves("", "all"); }}>Clear</button>
            </form>
            <div className="leave-table-wrap"><table className="leave-table">
              <thead><tr><th>STAFF MEMBER</th><th>ROLE</th><th>LEAVE PERIOD</th><th>REASON</th><th>STATUS</th><th>REVIEWED BY</th><th>ACTIONS</th></tr></thead>
              <tbody>{leaveLoading && adminLeaves.length === 0 ? <tr><td colSpan="7">Loading leave requests...</td></tr> : adminLeaves.length === 0 ? <tr><td colSpan="7"><div className="leave-empty-state"><span>▤</span><strong>No leave requests found</strong><p>No database records match the selected filters.</p></div></td></tr> : adminLeaves.map(item => <tr key={item.leave_id}>
                <td><strong>{item.staff_name}</strong><small>{item.staff_email}</small></td><td>{item.role}</td><td>{item.from_date}<small>to {item.to_date}</small></td><td className="leave-reason-cell">{item.reason}</td><td><span className={`leave-status-pill ${String(item.status || "").toLowerCase()}`}>{item.status}</span></td><td>{item.approved_by || "—"}</td>
                <td><div className="leave-action-buttons">{String(item.status || "").toLowerCase() === "pending" ? <><button type="button" className="leave-approve-button" disabled={leaveLoading} onClick={() => reviewLeave(item.leave_id, "Approved")}>Approve</button><button type="button" className="leave-reject-button" disabled={leaveLoading} onClick={() => reviewLeave(item.leave_id, "Rejected")}>Reject</button></> : <span className="leave-reviewed-label">Reviewed</span>}</div></td>
              </tr>)}</tbody>
            </table></div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "appointments") {
      const countFor = (name) => Number(appointmentCounts[String(name).toLowerCase()] || 0);
      return (
        <div className="appointment-management-page">
          <div className="section-heading appointment-page-heading">
            <div><span className="eyebrow">HOSPITAL OPERATIONS</span><h2>Appointment Management</h2><p className="dashboard-subtitle">Monitor patient bookings from the hospital database.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadAdminAppointments} disabled={appointmentLoading}>{appointmentLoading ? "Loading..." : "↻ Refresh"}</button>
          </div>
          {appointmentError && <div className="user-alert user-alert-error">{appointmentError}</div>}
          <div className="appointment-stats-grid">
            <article className="appointment-stat-card"><span className="appointment-stat-icon">▦</span><div><small>Total Appointments</small><strong>{appointmentTotal}</strong><em>Database records</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon pending">◷</span><div><small>Pending</small><strong>{countFor("pending")}</strong><em>Current status</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon confirmed">✓</span><div><small>Confirmed</small><strong>{countFor("confirmed")}</strong><em>Current status</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon cancelled">×</span><div><small>Cancelled</small><strong>{countFor("cancelled")}</strong><em>Current status</em></div></article>
          </div>
          <section className="appointment-directory-card">
            <div className="appointment-directory-heading"><div><h3>Appointment Directory</h3><p>Search and filter real appointment records.</p></div><span className="appointment-record-count">{adminAppointments.length} records shown</span></div>
            <form className="appointment-filter-preview" onSubmit={event => { event.preventDefault(); loadAdminAppointments(); }}>
              <input className="appointment-search-preview" type="search" value={appointmentSearch} onChange={event => setAppointmentSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID" />
              <select className="appointment-filter-chip" value={appointmentStatusFilter} onChange={event => setAppointmentStatusFilter(event.target.value)}><option value="all">All statuses</option>{Object.keys(appointmentCounts).map(status => <option key={status} value={status}>{status.replace(/\b\w/g, c => c.toUpperCase())}</option>)}</select>
              <input className="appointment-filter-chip" type="date" value={appointmentDateFilter} onChange={event => setAppointmentDateFilter(event.target.value)} aria-label="Filter by appointment date" />
              <button type="submit" className="user-primary-button" disabled={appointmentLoading}>Apply</button>
              <button type="button" className="user-secondary-button" onClick={() => { setAppointmentSearch(""); setAppointmentStatusFilter("all"); setAppointmentDateFilter(""); setTimeout(loadAdminAppointments, 0); }}>Clear</button>
            </form>
            <div className="appointment-table-wrap"><table className="appointment-table">
              <thead><tr><th>APPOINTMENT</th><th>PATIENT</th><th>DOCTOR</th><th>OP NUMBER</th><th>DATE & TIME</th><th>STATUS</th></tr></thead>
              <tbody>{appointmentLoading ? <tr><td colSpan="6">Loading appointment records...</td></tr> : adminAppointments.length === 0 ? <tr><td colSpan="6"><div className="appointment-empty-state"><span>▤</span><strong>No appointment records found</strong><p>There are no database records matching these filters.</p></div></td></tr> : adminAppointments.map(item => <tr key={item.appointment_id}><td>APT-{item.appointment_id}</td><td><strong>{item.patient_name}</strong><small>Patient ID: {item.patient_id}</small></td><td>{item.doctor_name}</td><td>{item.op_number || "—"}</td><td>{item.appointment_date || "—"}<small>{item.start_time || ""}{item.end_time ? ` – ${item.end_time}` : ""}</small></td><td><span className={`appointment-status-pill ${String(item.status || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{item.status || "Unknown"}</span></td></tr>)}</tbody>
            </table></div>
          </section>
        </div>
      );
    }



    if (role === "Receptionist" && activeSection === "history") {
      return (
        <div className="reception-history-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient History</h2><p className="dashboard-subtitle">Read-only appointment and clinical history recorded in the hospital database.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatientHistory()} disabled={receptionHistoryLoading}>{receptionHistoryLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {receptionHistoryError && <div className="user-alert user-alert-error" role="alert">{receptionHistoryError}</div>}
          <form className="reception-history-filters" onSubmit={event => { event.preventDefault(); loadReceptionPatientHistory(); }}><input type="search" value={receptionHistorySearch} onChange={event => setReceptionHistorySearch(event.target.value)} placeholder="Search patient, patient ID, OP number or appointment ID"/><input type="number" min="1" value={receptionHistoryDoctor} onChange={event => setReceptionHistoryDoctor(event.target.value)} placeholder="Doctor user ID (optional)"/><label>From <input type="date" value={receptionHistoryFrom} onChange={event => setReceptionHistoryFrom(event.target.value)}/></label><label>To <input type="date" value={receptionHistoryTo} onChange={event => setReceptionHistoryTo(event.target.value)}/></label><button className="user-primary-button" type="submit" disabled={receptionHistoryLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionHistorySearch(""); setReceptionHistoryDoctor(""); setReceptionHistoryFrom(""); setReceptionHistoryTo(""); setReceptionHistorySelected(null); setTimeout(() => loadReceptionPatientHistory(""), 0); }}>Clear</button></form>
          <div className="reception-history-layout"><section className="reception-history-list"><div className="reception-history-list-head"><div><h3>Patient records</h3><p>{receptionHistoryRows.length} appointment record(s)</p></div></div>{receptionHistoryLoading && !receptionHistoryRows.length ? <p className="reception-history-empty">Loading history...</p> : !receptionHistoryRows.length ? <p className="reception-history-empty">No patient history records found.</p> : receptionHistoryRows.map(item => <button type="button" key={item.appointment_id} className={`reception-history-row ${receptionHistorySelected?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => setReceptionHistorySelected(item)}><span className="reception-history-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span><strong>{item.patient_name}</strong><small>{item.op_number} · Patient #{item.patient_id}</small><small>{item.appointment_date} · {item.doctor_name}</small></span><b>›</b></button>)}</section>
          <section className="reception-history-detail">{!receptionHistorySelected ? <div className="reception-history-empty"><strong>Select a patient record</strong><p>Choose an appointment to view its recorded details.</p></div> : <><div className="reception-history-detail-head"><div><span className="eyebrow">PATIENT RECORD</span><h3>{receptionHistorySelected.patient_name}</h3><p>{receptionHistorySelected.op_number} · Appointment #{receptionHistorySelected.appointment_id}</p></div><span className="appointment-status-pill">{receptionHistorySelected.status}</span></div><div className="reception-history-facts">{[["Patient ID",receptionHistorySelected.patient_id],["Phone",receptionHistorySelected.patient_phone],["Email",receptionHistorySelected.patient_email],["Date of birth",receptionHistorySelected.date_of_birth],["Gender",receptionHistorySelected.gender],["Blood group",receptionHistorySelected.blood_group],["Doctor",receptionHistorySelected.doctor_name],["Appointment",`${receptionHistorySelected.appointment_date || ""} ${receptionHistorySelected.start_time || ""}`],["Address",receptionHistorySelected.address]].map(([label,value]) => <div key={label}><small>{label}</small><strong>{value || "Not recorded"}</strong></div>)}</div><div className="reception-history-clinical"><h4>Consultation</h4>{!receptionHistorySelected.has_consultation ? <p>No consultation has been recorded for this appointment.</p> : <>{[["Symptoms",receptionHistorySelected.symptoms],["Diagnosis",receptionHistorySelected.diagnosis],["Treatment plan",receptionHistorySelected.treatment_plan],["Consultation notes",receptionHistorySelected.consultation_notes],["Follow-up date",receptionHistorySelected.followup_date]].map(([label,value]) => <div key={label}><small>{label}</small><p>{value || "Not recorded"}</p></div>)}</>}</div><div className="reception-history-clinical"><h4>Prescriptions</h4>{!receptionHistorySelected.prescriptions?.length ? <p>No prescriptions recorded.</p> : receptionHistorySelected.prescriptions.map(rx => <article className="reception-history-prescription" key={rx.prescription_id}><strong>Prescription #{rx.prescription_id}</strong><small>{rx.prescribed_at ? new Date(rx.prescribed_at).toLocaleString() : "Date not recorded"}</small>{rx.instructions && <p>{rx.instructions}</p>}{rx.items?.map((item,index) => <p key={index}><b>{item.medicine_name}</b> · {item.dosage || "Dosage not recorded"} · {item.frequency || "Frequency not recorded"} · {item.duration || "Duration not recorded"}{item.instructions ? ` · ${item.instructions}` : ""}</p>)}</article>)}</div></>}</section></div>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "checkin") {
      const checkedCount = checkinRows.filter(row => row.checked_in).length;
      return (
        <div className="reception-checkin-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient Check-in</h2><p className="dashboard-subtitle">Check in patients with appointments scheduled for the selected date.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionCheckins()} disabled={checkinLoading}>{checkinLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {checkinError && <div className="user-alert user-alert-error" role="alert">{checkinError}</div>}
          {checkinMessage && <div className="user-alert user-alert-success" role="status">{checkinMessage}</div>}
          <div className="reception-checkin-stats"><article><small>Appointments</small><strong>{checkinRows.length}</strong></article><article><small>Checked in</small><strong>{checkedCount}</strong></article><article><small>Waiting</small><strong>{checkinRows.length - checkedCount}</strong></article></div>
          <form className="reception-checkin-filters" onSubmit={event => { event.preventDefault(); loadReceptionCheckins(); }}><input type="search" value={checkinSearch} onChange={event => setCheckinSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID"/><input type="date" value={checkinDate} onChange={event => setCheckinDate(event.target.value)}/><button className="user-primary-button" type="submit" disabled={checkinLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { const today = new Date().toISOString().slice(0,10); setCheckinSearch(""); setCheckinDate(today); loadReceptionCheckins("", today); }}>Today</button></form>
          <section className="reception-checkin-table-card"><div className="reception-checkin-table-head"><div><h3>Appointment queue</h3><p>Live appointments and check-in timestamps from the database.</p></div></div><div className="reception-checkin-table-wrap"><table><thead><tr><th>OP NUMBER</th><th>PATIENT</th><th>DOCTOR</th><th>APPOINTMENT TIME</th><th>CHECK-IN STATUS</th><th>ACTION</th></tr></thead><tbody>{checkinLoading ? <tr><td colSpan="6">Loading today's appointments...</td></tr> : checkinRows.length === 0 ? <tr><td colSpan="6"><div className="reception-checkin-empty"><strong>No appointments found</strong><p>No eligible appointment records were found for this date.</p></div></td></tr> : checkinRows.map(row => <tr key={row.appointment_id}><td><strong>{row.op_number}</strong><small>APT-{row.appointment_id}</small></td><td><strong>{row.patient_name}</strong><small>Patient #{row.patient_id} · {row.patient_phone || "No phone"}</small></td><td>{row.doctor_name}</td><td>{row.start_time} – {row.end_time}<small>{row.appointment_date}</small></td><td><span className={`reception-checkin-status ${row.checked_in ? "checked" : "waiting"}`}>{row.checked_in ? "Checked in" : "Waiting"}</span>{row.checkin_time && <small className="reception-checkin-time">{new Date(row.checkin_time).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small>}</td><td>{row.checked_in ? <span className="reception-action-muted">Already checked in</span> : <button type="button" className="reception-checkin-action" onClick={() => submitReceptionCheckin(row.appointment_id)} disabled={checkinSavingId === row.appointment_id}>{checkinSavingId === row.appointment_id ? "Saving..." : "Mark arrived"}</button>}</td></tr>)}</tbody></table></div></section>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "appointments") {
      return (
        <div className="reception-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Appointments Management</h2><p className="dashboard-subtitle">Manage appointments created by your receptionist account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionAppointments()} disabled={receptionAppointmentLoading}>{receptionAppointmentLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {receptionAppointmentError && <div className="user-alert user-alert-error" role="alert">{receptionAppointmentError}</div>}
          {receptionAppointmentMessage && <div className="user-alert user-alert-success" role="status">{receptionAppointmentMessage}</div>}
          <form className="reception-appointment-filters" onSubmit={e => { e.preventDefault(); loadReceptionAppointments(); }}><input type="search" value={receptionAppointmentSearch} onChange={e => setReceptionAppointmentSearch(e.target.value)} placeholder="Search patient, OP number or appointment ID"/><select value={receptionAppointmentStatus} onChange={e => setReceptionAppointmentStatus(e.target.value)}><option value="">All statuses</option><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select><input type="date" value={receptionAppointmentDate} onChange={e => setReceptionAppointmentDate(e.target.value)}/><button className="user-primary-button" type="submit" disabled={receptionAppointmentLoading}>Apply filters</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionAppointmentSearch(""); setReceptionAppointmentStatus(""); setReceptionAppointmentDate(""); loadReceptionAppointments("","",""); }}>Clear</button></form>
          <section className="reception-appointment-table-card"><div className="reception-appointment-table-head"><div><h3>Appointment records</h3><p>{receptionAppointments.length} database record(s)</p></div></div><div className="reception-appointment-table-wrap"><table><thead><tr><th>OP / APPOINTMENT</th><th>PATIENT</th><th>DOCTOR</th><th>DATE & TIME</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{receptionAppointmentLoading ? <tr><td colSpan="6">Loading appointment records...</td></tr> : receptionAppointments.length === 0 ? <tr><td colSpan="6"><div className="reception-appointment-empty"><strong>No appointments found</strong><p>No database records match your filters.</p></div></td></tr> : receptionAppointments.map(item => <tr key={item.appointment_id}><td><strong>{item.op_number || "—"}</strong><small>APT-{item.appointment_id}</small></td><td><strong>{item.patient_name}</strong><small>Patient #{item.patient_id} · {item.patient_phone || "No phone"}</small></td><td>{item.doctor_name}</td><td>{item.appointment_date}<small>{item.start_time} – {item.end_time}</small></td><td><span className={`appointment-status-pill ${String(item.status).toLowerCase().replace(/[^a-z0-9]+/g,"-")}`}>{item.status}</span></td><td>{!["cancelled","canceled","completed"].includes(String(item.status).toLowerCase()) ? <button type="button" className="reception-cancel-button" onClick={() => { setCancelAppointment(item); setCancelReason(""); }}>Cancel</button> : <span className="reception-action-muted">No action</span>}</td></tr>)}</tbody></table></div></section>
          {cancelAppointment && <div className="reception-cancel-backdrop"><form className="reception-cancel-dialog" onSubmit={submitReceptionCancellation}><div><span className="eyebrow">CANCEL APPOINTMENT</span><h3>Cancel {cancelAppointment.op_number}</h3><p>{cancelAppointment.patient_name} · {cancelAppointment.appointment_date} at {cancelAppointment.start_time}</p></div><label>Reason for cancellation<textarea required minLength={3} maxLength={500} rows={4} value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="Enter the reason for cancellation"/></label><p className="reception-cancel-policy">Cancellation is allowed only at least 1 hour before the appointment. The released time slot becomes available for rebooking.</p><div className="reception-cancel-actions"><button type="button" className="user-secondary-button" onClick={() => setCancelAppointment(null)} disabled={cancelSaving}>Keep appointment</button><button type="submit" className="reception-cancel-confirm" disabled={cancelSaving || cancelReason.trim().length < 3}>{cancelSaving ? "Cancelling..." : "Confirm cancellation"}</button></div></form></div>}
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "booking") {
      return (
        <div className="reception-booking-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Book Appointment</h2><p className="dashboard-subtitle">Choose an existing patient, doctor and available time slot.</p></div></div>
          {bookingError && <div className="user-alert user-alert-error" role="alert">{bookingError}</div>}
          {bookingMessage && <div className="user-alert user-alert-success" role="status">{bookingMessage}</div>}
          {bookingConfirmation && <section className="reception-booking-confirmation"><span>BOOKING CONFIRMED</span><h3>{bookingConfirmation.op_number}</h3><p>{bookingConfirmation.patient_name} · Dr. {bookingConfirmation.doctor_name}</p><p>{bookingConfirmation.appointment_date} · {bookingConfirmation.start_time} – {bookingConfirmation.end_time}</p><strong>Status: {bookingConfirmation.status}</strong></section>}
          <form className="reception-booking-card" onSubmit={submitReceptionBooking}>
            <div className="reception-booking-step"><span>01</span><div><h3>Select patient</h3><p>Search the existing patient database.</p></div></div>
            <div className="reception-booking-patient-search"><input type="search" value={bookingPatientSearch} onChange={e => setBookingPatientSearch(e.target.value)} placeholder="Search patient by name, phone, email or ID"/><button type="button" className="user-secondary-button" onClick={() => loadBookingPatients()} disabled={bookingLoading}>Search</button></div>
            <label className="reception-booking-field">Patient *<select required value={bookingForm.patient_id} onChange={e => setBookingForm(v => ({ ...v, patient_id: e.target.value }))}><option value="">Select patient</option>{bookingPatients.map(p => <option key={p.patient_id} value={p.patient_id}>{p.name} · Patient #{p.patient_id} · {p.phone || p.email}</option>)}</select></label>
            <div className="reception-booking-step"><span>02</span><div><h3>Select department and doctor</h3><p>Only active doctors are listed.</p></div></div>
            <div className="reception-booking-grid"><label className="reception-booking-field">Department<select value={bookingForm.department_id} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,department_id:value,doctor_id:"",slot_id:""})); loadBookingDoctors(value); }}><option value="">All departments</option>{bookingDepartments.map(d => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}</select></label><label className="reception-booking-field">Doctor *<select required value={bookingForm.doctor_id} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,doctor_id:value,slot_id:""})); setBookingSlots([]); }}><option value="">Select doctor</option>{bookingDoctors.map(d => <option key={d.doctor_id} value={d.doctor_id}>{d.doctor_name} · {d.department_name}</option>)}</select></label></div>
            <div className="reception-booking-step"><span>03</span><div><h3>Choose date and time</h3><p>Only available slots configured for the selected doctor are shown.</p></div></div>
            <div className="reception-booking-grid"><label className="reception-booking-field">Appointment date *<input type="date" required min={new Date().toISOString().slice(0,10)} value={bookingForm.slot_date} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,slot_date:value,slot_id:""})); setBookingSlots([]); }} /></label><div className="reception-booking-field"><span>Available time slots *</span><button type="button" className="user-secondary-button reception-slot-refresh" disabled={!bookingForm.doctor_id || !bookingForm.slot_date || bookingLoading} onClick={() => loadBookingSlots()}>{bookingLoading ? "Loading..." : "Show available slots"}</button></div></div>
            <div className="reception-booking-slots">{bookingSlots.length === 0 ? <p>{bookingForm.doctor_id && bookingForm.slot_date ? "No available slots loaded. Click Show available slots or check the doctor's schedule." : "Select a doctor and date to view available time slots."}</p> : bookingSlots.map(slot => <label key={slot.slot_id} className={`reception-slot-option ${String(bookingForm.slot_id)===String(slot.slot_id)?"selected":""}`}><input type="radio" name="booking-slot" value={slot.slot_id} checked={String(bookingForm.slot_id)===String(slot.slot_id)} onChange={e => setBookingForm(v => ({...v,slot_id:e.target.value}))}/><span>{slot.start_time} – {slot.end_time}</span></label>)}</div>
            <div className="reception-booking-actions"><button type="submit" className="user-primary-button" disabled={bookingSaving}>{bookingSaving ? "Booking..." : "Confirm Appointment"}</button><button type="button" className="user-secondary-button" disabled={bookingSaving} onClick={() => { setBookingForm({patient_id:"",department_id:"",doctor_id:"",slot_date:"",slot_id:""}); setBookingSlots([]); setBookingConfirmation(null); setBookingMessage(""); setBookingError(""); }}>Reset</button></div>
          </form>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "register") {
      return (
        <div className="reception-patient-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Register Patient</h2><p className="dashboard-subtitle">Create a patient account and save the patient's details to the hospital database.</p></div></div>
          {receptionPatientMessage && <div className="user-alert user-alert-success" role="status">{receptionPatientMessage}</div>}
          {receptionPatientError && <div className="user-alert user-alert-error" role="alert">{receptionPatientError}</div>}
          <form className="reception-patient-form" onSubmit={submitReceptionPatient} autoComplete="off">
            <div className="reception-patient-form-heading"><h3>Patient information</h3><p>Fields marked * are required. Email and phone must be unique.</p></div>
            <div className="reception-patient-fields">
              <label>Full name *<input required minLength="2" maxLength="120" value={receptionPatientForm.name} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, name: e.target.value })} placeholder="Enter patient name" /></label>
              <label>Email address *<input type="email" required value={receptionPatientForm.email} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, email: e.target.value })} placeholder="patient@example.com" /></label>
              <label>Temporary login password *<input type="password" required minLength="8" maxLength="128" autoComplete="new-password" value={receptionPatientForm.password} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, password: e.target.value })} placeholder="At least 8 characters" /></label>
              <label>Phone number *<input type="tel" required inputMode="numeric" maxLength="10" value={receptionPatientForm.phone} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, phone: normalizePhone(e.target.value) })} placeholder="10-digit mobile number" /></label>
              <label>Date of birth<input type="date" value={receptionPatientForm.date_of_birth} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, date_of_birth: e.target.value })} /></label>
              <label>Gender<select value={receptionPatientForm.gender} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, gender: e.target.value })}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option></select></label>
              <label>Blood group<select value={receptionPatientForm.blood_group} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, blood_group: e.target.value })}><option value="">Select blood group</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(group => <option key={group}>{group}</option>)}</select></label>
              <label className="reception-patient-address">Address<textarea rows="3" value={receptionPatientForm.address} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, address: e.target.value })} placeholder="Enter patient address" /></label>
            </div>
            <div className="reception-patient-form-actions"><button type="submit" className="user-primary-button" disabled={receptionPatientSaving}>{receptionPatientSaving ? "Registering..." : "Register Patient"}</button><button type="button" className="user-secondary-button" disabled={receptionPatientSaving} onClick={() => { setReceptionPatientForm({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" }); setReceptionPatientError(""); setReceptionPatientMessage(""); }}>Clear Form</button></div>
          </form>
          <section className="reception-patient-list"><div className="section-heading"><div><h3>Recently registered patients</h3><p className="dashboard-subtitle">Live records returned by the database. OP numbers are assigned when appointments are booked.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatients("")} disabled={receptionPatientLoading}>↻ Refresh</button></div>
            <div className="reception-patient-table-wrap"><table><thead><tr><th>PATIENT ID</th><th>NAME</th><th>PHONE</th><th>EMAIL</th><th>DATE OF BIRTH</th></tr></thead><tbody>{receptionPatientLoading ? <tr><td colSpan="5">Loading patient records...</td></tr> : receptionPatients.length === 0 ? <tr><td colSpan="5"><div className="reception-patient-empty"><strong>No patient records found</strong><p>No records are currently returned by the database.</p></div></td></tr> : receptionPatients.slice(0,8).map(patient => <tr key={patient.patient_id}><td>#{patient.patient_id}</td><td><strong>{patient.name}</strong></td><td>{patient.phone || "—"}</td><td>{patient.email}</td><td>{patient.date_of_birth || "—"}</td></tr>)}</tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "patients") {
      return (
        <div className="reception-patient-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient Management</h2><p className="dashboard-subtitle">Find patient records, review details and update contact information.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatients()} disabled={receptionPatientLoading}>↻ Refresh</button></div>
          {receptionPatientError && <div className="user-alert user-alert-error" role="alert">{receptionPatientError}</div>}
          {receptionPatientMessage && <div className="user-alert user-alert-success" role="status">{receptionPatientMessage}</div>}
          <form className="reception-patient-search" onSubmit={e => { e.preventDefault(); loadReceptionPatients(); }}><input type="search" value={receptionPatientSearch} onChange={e => setReceptionPatientSearch(e.target.value)} placeholder="Search by patient name, ID, phone or email"/><button className="user-primary-button" type="submit" disabled={receptionPatientLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionPatientSearch(""); loadReceptionPatients(""); }}>Clear</button></form>
          <section className="reception-patient-list"><div className="reception-patient-table-wrap"><table><thead><tr><th>PATIENT ID</th><th>NAME</th><th>PHONE</th><th>EMAIL</th><th>GENDER</th><th>BLOOD GROUP</th><th>ACTIONS</th></tr></thead><tbody>{receptionPatientLoading ? <tr><td colSpan="7">Loading patient records...</td></tr> : receptionPatients.length === 0 ? <tr><td colSpan="7"><div className="reception-patient-empty"><strong>No patient records found</strong><p>Try another search term or register a new patient.</p></div></td></tr> : receptionPatients.map(patient => <tr key={patient.patient_id}><td>#{patient.patient_id}</td><td><strong>{patient.name}</strong></td><td>{patient.phone || "—"}</td><td>{patient.email}</td><td>{patient.gender || "—"}</td><td>{patient.blood_group || "—"}</td><td><div className="reception-patient-actions"><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientDetail(patient)}>View</button><button type="button" className="user-primary-button" onClick={() => startReceptionPatientEdit(patient)}>Edit</button></div></td></tr>)}</tbody></table></div></section>
          {receptionPatientDetail && <div className="reception-patient-modal-backdrop" role="presentation" onClick={() => setReceptionPatientDetail(null)}><section className="reception-patient-modal" role="dialog" aria-modal="true" aria-labelledby="reception-patient-detail-title" onClick={e => e.stopPropagation()}><div className="reception-patient-modal-head"><div><span className="eyebrow">PATIENT RECORD</span><h3 id="reception-patient-detail-title">{receptionPatientDetail.name}</h3></div><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientDetail(null)}>Close</button></div><dl className="reception-patient-detail-grid">{[["Patient ID", `#${receptionPatientDetail.patient_id}`],["Email",receptionPatientDetail.email],["Phone",receptionPatientDetail.phone],["Date of birth",receptionPatientDetail.date_of_birth],["Gender",receptionPatientDetail.gender],["Blood group",receptionPatientDetail.blood_group],["Address",receptionPatientDetail.address]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><p className="reception-patient-note">Appointment history is available through the appointment records page.</p></section></div>}
          {receptionPatientEditing && <div className="reception-patient-modal-backdrop" role="presentation"><form className="reception-patient-modal" onSubmit={saveReceptionPatientEdit}><div className="reception-patient-modal-head"><div><span className="eyebrow">UPDATE RECORD</span><h3>Edit patient details</h3></div><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientEditing(null)}>Close</button></div><div className="reception-patient-edit-grid"><label>Full name *<input required minLength="2" value={receptionPatientEditForm.name} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,name:e.target.value})}/></label><label>Phone number *<input required maxLength="10" value={receptionPatientEditForm.phone} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,phone:normalizePhone(e.target.value)})}/></label><label>Date of birth<input type="date" value={receptionPatientEditForm.date_of_birth} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,date_of_birth:e.target.value})}/></label><label>Gender<select value={receptionPatientEditForm.gender} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,gender:e.target.value})}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option></select></label><label>Blood group<select value={receptionPatientEditForm.blood_group} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,blood_group:e.target.value})}><option value="">Select blood group</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(group => <option key={group}>{group}</option>)}</select></label><label className="reception-patient-edit-address">Address<textarea rows="3" value={receptionPatientEditForm.address} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,address:e.target.value})}/></label></div><div className="reception-patient-modal-actions"><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientEditing(null)} disabled={receptionPatientSaving}>Cancel</button><button type="submit" className="user-primary-button" disabled={receptionPatientSaving}>{receptionPatientSaving ? "Saving..." : "Save changes"}</button></div></form></div>}
        </div>
      );
    }

    return (
      <div className="dashboard-panel">
        <span className="eyebrow">{role?.toUpperCase()} PORTAL</span>
        <h2>{currentItem?.title || "Section"}</h2>
        <p>{sectionDescriptions[activeSection] || "This section will be connected to the backend."}</p>
        <p className="dashboard-subtitle">
          This page is a frontend placeholder. It does not create or display fake medical or appointment records.
        </p>
        <button className="back-button" type="button" onClick={() => setActiveSection("overview")}>
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  function renderDashboard() {
    const role = currentUser?.role || "User";
    const roleIcon = roles.find(item => item.name === role)?.icon || "👤";

    return (
      <section className="patient-dashboard">
        <div className="dashboard-welcome">
          <div>
            <span className="eyebrow">{role.toUpperCase()} PORTAL</span>
            <h1>Welcome, {currentUser?.name || role}!</h1>
            <p>Manage your {role.toLowerCase()} portal services.</p>
          </div>
          <div className="dashboard-avatar">{roleIcon}</div>
        </div>

        <div className="dashboard-layout">
          <aside className="dashboard-sidebar">
            <h3>{role} Menu</h3>
            {menuItems.map(item => (
              <button key={item.key}
                className={activeSection === item.key ? "active" : ""}
                onClick={() => setActiveSection(item.key)}>
                {item.icon} {item.title}
              </button>
            ))}
            <button type="button" className="logout-button" onClick={handleLogout}>
              ↪ Logout
            </button>
          </aside>

          <div className="dashboard-content">
            {renderDashboardContent()}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="app">
      <nav className="navbar">
        <div className="brand">
          <span className="brand-icon">✚</span>
          <span>Care<span className="brand-light">Point</span></span>
        </div>
        <span className="nav-label">HOSPITAL MANAGEMENT SYSTEM</span>
        {dashboard && (
          <button type="button" className="nav-logout" onClick={handleLogout}>
            Logout
          </button>
        )}
      </nav>

      <main className="main">
        {dashboard ? renderDashboard() : !selectedRole ? (
          <>
            <section className="hero">
              <div className="hero-content">
                <span className="eyebrow">WELCOME TO CAREPOINT</span>
                <h1>Healthcare management,<br />made simpler.</h1>
                <p>
                  One connected platform for hospital administration,
                  doctors, receptionists and patients.
                </p>
              </div>
              <div className="hero-symbol">✚</div>
            </section>

            <section className="role-section">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">GET STARTED</span>
                  <h2>Select your portal</h2>
                  <p>Choose your role to continue.</p>
                </div>
              </div>
              <div className="role-grid">
                {roles.map(role => (
                  <article className="role-card" key={role.name}>
                    <div className="role-icon">{role.icon}</div>
                    <h3>{role.name}</h3>
                    <p>{role.desc}</p>
                    <button type="button" className="role-button"
                      onClick={() => openLogin(role.name)}>
                      Continue as {role.name} <span>→</span>
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="login-section">
            <button type="button" className="back-button" onClick={goBack}>
              <span>←</span> Back to portals
            </button>

            <div className="login-card">
              <div className="login-icon">{selectedRoleData?.icon}</div>
              <span className="eyebrow">CAREPOINT PORTAL</span>
              <h2>
                {selectedRole === "Patient" && isRegister
                  ? "Create Patient Account"
                  : `${selectedRole} Sign In`}
              </h2>
              <p>
                {selectedRole === "Patient" && isRegister
                  ? "Enter your details to create your account."
                  : "Enter your account details to continue."}
              </p>

              <form onSubmit={isRegister ? handleRegister : handleLogin}>
                {selectedRole === "Patient" && isRegister && (
                  <>
                    <label htmlFor="name">Full name</label>
                    <input id="name" type="text" placeholder="Enter your full name"
                      value={name} onChange={event => setName(event.target.value)}
                      minLength={2} maxLength={120} required />

                    <label htmlFor="phone">Phone number</label>
                    <input id="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
                      placeholder="Enter 10-digit phone number" value={phone}
                      onChange={event => setPhone(normalizePhone(event.target.value))}
                      maxLength={10} minLength={10} required />
                  </>
                )}

                <label htmlFor="email">Email address</label>
                <input id="email" type="email" placeholder="Enter your email"
                  value={email} onChange={event => { setEmail(event.target.value); setMessage(""); }}
                  autoComplete="off" required />

                <label htmlFor="password">Password</label>
                <input id="password" type="password" placeholder="Enter your password"
                  value={password} onChange={event => { setPassword(event.target.value); setMessage(""); }}
                  minLength={isRegister ? 8 : undefined} maxLength={128} required />

                <button className="login-button" type="submit" disabled={loading}>
                  {loading ? "Please wait..." : isRegister ? "Create Account" : "Sign In"}
                  <span>→</span>
                </button>
              </form>

              {selectedRole === "Patient" && (
                <div className="account-switch">
                  {isRegister ? (
                    <p>Already have an account?{" "}
                      <button type="button" onClick={() => { setIsRegister(false); clearForm(); }}>
                        Sign In
                      </button>
                    </p>
                  ) : (
                    <p>New patient?{" "}
                      <button type="button" onClick={() => { setIsRegister(true); clearForm(); }}>
                        Create New Account
                      </button>
                    </p>
                  )}
                </div>
              )}

              {message && <p className="message" role="status">{message}</p>}
              <p className="security-note">Secure hospital portal access</p>
            </div>
          </section>
        )}
      </main>

      <footer>© 2026 CarePoint Hospital Management System</footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const API_URL = "http://127.0.0.1:8000";

// Shared validation helpers used by every account form in this frontend.
function normalizePhone(value) {
  return value.replace(/\D/g, "").slice(0, 10);
}

function isValidPhone(value) {
  return /^[0-9]{10}$/.test(value);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

const roles = [
  { name: "Admin", icon: "⚙️", desc: "Manage doctors, patients, staff and departments." },
  { name: "Doctor", icon: "🩺", desc: "Manage appointments, availability and consultations." },
  { name: "Receptionist", icon: "🧑‍💼", desc: "Register patients, book appointments and check in." },
  { name: "Patient", icon: "🏥", desc: "Find doctors, book appointments and view your records." }
];

const roleMenus = {
  Admin: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Hospital administration overview." },
    { key: "users", title: "User Management", icon: "👥", desc: "Manage doctor, receptionist and patient accounts." },
    { key: "doctors", title: "Doctors", icon: "🩺", desc: "Manage doctor accounts and details." },
    { key: "patients", title: "Patients", icon: "👥", desc: "View and manage registered patients." },
    { key: "receptionists", title: "Receptionists", icon: "🧑‍💼", desc: "Manage reception staff accounts." },
    { key: "departments", title: "Departments", icon: "🏥", desc: "Manage hospital departments." },
    { key: "appointments", title: "Appointments", icon: "📅", desc: "View and manage hospital appointments." },
    { key: "schedules", title: "Doctor Schedules", icon: "🕒", desc: "Manage doctors’ weekly working hours." },
    { key: "leaves", title: "Leave Requests", icon: "🗓️", desc: "Review staff leave requests." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your administrator account." }
  ],
  Doctor: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Doctor workspace overview." },
    { key: "appointments", title: "My Appointments", icon: "📅", desc: "View your assigned appointments." },
    { key: "availability", title: "My Availability", icon: "🕒", desc: "Manage your available time slots." },
    { key: "history", title: "Patient History", icon: "📋", desc: "View authorized patient records." },
    { key: "consultations", title: "Consultations", icon: "🩺", desc: "Record consultation details." },
    { key: "leaves", title: "Apply Leave", icon: "🗓️", desc: "Submit a leave request." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your doctor account." }
  ],
  Receptionist: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Reception workspace overview." },
    { key: "register", title: "Register Patient", icon: "➕", desc: "Register a new patient." },
    { key: "patients", title: "Patient Search", icon: "🔎", desc: "Find registered patients." },
    { key: "booking", title: "Book Appointment", icon: "📅", desc: "Book an appointment for a patient." },
    { key: "appointments", title: "Appointments", icon: "🗓️", desc: "View appointment bookings." },
    { key: "checkin", title: "Patient Check-in", icon: "✅", desc: "Check in patients for appointments." },
    { key: "history", title: "Patient History", icon: "📋", desc: "View permitted patient history." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your receptionist account." }
  ],
  Patient: [
    { key: "overview", title: "Dashboard", icon: "🏠", desc: "Patient portal overview." },
    { key: "booking", title: "Book Appointment", icon: "📅", desc: "Find doctors and book an appointment." },
    { key: "appointments", title: "My Appointments", icon: "🗓️", desc: "View and manage your appointments." },
    { key: "history", title: "Medical History", icon: "📋", desc: "View your medical records." },
    { key: "profile", title: "My Profile", icon: "👤", desc: "View your personal account details." }
  ]
};

const sectionDescriptions = {
  patients: "Patient records will be loaded from PostgreSQL after the patient management API is implemented.",
  receptionists: "Receptionist account management will be connected to the backend API next.",
  departments: "Department records will be loaded from PostgreSQL after the department API is implemented.",
  appointments: "Appointment records will be loaded from the database after the appointment API is implemented.",
  leaves: "Leave requests will be loaded from the database after the leave management API is implemented.",
  availability: "Your doctor schedule and available time slots will be connected to the backend next.",
  history: "Only medical records that the signed-in user is authorized to access will be displayed here.",
  consultations: "Create and update consultation records for your assigned appointments.",
  register: "Patient registration for reception staff will be connected to the backend next.",
  booking: "Doctor search and live appointment slot booking will be connected to the backend next.",
  checkin: "Patient check-in and OP number workflow will be connected to the backend next."
};

function App() {
  // Apply autofill prevention across every form and input in the CarePoint app.
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;

    const disableAutofill = () => {
      root.querySelectorAll("form").forEach(form => {
        form.setAttribute("autocomplete", "off");
      });

      root.querySelectorAll("input").forEach((input, index) => {
        const type = (input.getAttribute("type") || "text").toLowerCase();
        input.setAttribute(
          "autocomplete",
          type === "password" ? "new-password" : "off"
        );
        if (!input.getAttribute("name")) {
          input.setAttribute("name", `carepoint-field-${index}`);
        }
      });
    };

    disableAutofill();
    const observer = new MutationObserver(disableAutofill);
    observer.observe(root, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);
  const [selectedRole, setSelectedRole] = useState(null);
  const [isRegister, setIsRegister] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const token = localStorage.getItem("access_token");
      const user = JSON.parse(localStorage.getItem("user") || "null");
      if (token && user && roleMenus[user.role]) return user;
    } catch {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
    }
    return null;
  });

  // Doctor management state (Admin only)
  const [doctors, setDoctors] = useState([]);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorMessage, setDoctorMessage] = useState("");
  const [doctorError, setDoctorError] = useState("");
  const [editingDoctorId, setEditingDoctorId] = useState(null);
  const [doctorForm, setDoctorForm] = useState({
    name: "", email: "", password: "", phone: "", department_id: ""
  });

  // Admin user management state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userLoading, setUserLoading] = useState(false);
  const [userMessage, setUserMessage] = useState("");
  const [userError, setUserError] = useState("");

  // Admin receptionist management state
  const [receptionists, setReceptionists] = useState([]);
  const [receptionistSearch, setReceptionistSearch] = useState("");
  const [receptionistLoading, setReceptionistLoading] = useState(false);
  const [receptionistMessage, setReceptionistMessage] = useState("");
  const [receptionistError, setReceptionistError] = useState("");
  const [editingReceptionistId, setEditingReceptionistId] = useState(null);
  const [receptionistForm, setReceptionistForm] = useState({
    name: "", email: "", password: "", phone: "",
    employee_code: "", joining_date: ""
  });

  // Admin patient management state
  const [patients, setPatients] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardSummaryLoading, setDashboardSummaryLoading] = useState(false);
  const [dashboardSummaryError, setDashboardSummaryError] = useState("");
  const [doctorDashboardSummary, setDoctorDashboardSummary] = useState(null);
  const [doctorDashboardLoading, setDoctorDashboardLoading] = useState(false);
  const [doctorDashboardError, setDoctorDashboardError] = useState("");
  const [receptionDashboardSummary, setReceptionDashboardSummary] = useState(null);
  const [receptionDashboardLoading, setReceptionDashboardLoading] = useState(false);
  const [receptionDashboardError, setReceptionDashboardError] = useState("");

  // Receptionist patient registration and search
  const [receptionPatients, setReceptionPatients] = useState([]);
  const [receptionPatientSearch, setReceptionPatientSearch] = useState("");
  const [receptionPatientLoading, setReceptionPatientLoading] = useState(false);
  const [receptionPatientSaving, setReceptionPatientSaving] = useState(false);
  const [receptionPatientError, setReceptionPatientError] = useState("");
  const [receptionPatientMessage, setReceptionPatientMessage] = useState("");
  const [receptionPatientForm, setReceptionPatientForm] = useState({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
  const [receptionPatientEditing, setReceptionPatientEditing] = useState(null);
  const [receptionPatientEditForm, setReceptionPatientEditForm] = useState({ name: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
  const [receptionPatientDetail, setReceptionPatientDetail] = useState(null);

  // Receptionist appointment booking
  const [bookingPatients, setBookingPatients] = useState([]);
  const [bookingPatientSearch, setBookingPatientSearch] = useState("");
  const [bookingDepartments, setBookingDepartments] = useState([]);
  const [bookingDoctors, setBookingDoctors] = useState([]);
  const [bookingSlots, setBookingSlots] = useState([]);
  const [bookingForm, setBookingForm] = useState({ patient_id: "", department_id: "", doctor_id: "", slot_date: "", slot_id: "" });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingConfirmation, setBookingConfirmation] = useState(null);


  // Receptionist appointment directory and cancellation
  const [receptionAppointments, setReceptionAppointments] = useState([]);
  const [receptionAppointmentSearch, setReceptionAppointmentSearch] = useState("");
  const [receptionAppointmentStatus, setReceptionAppointmentStatus] = useState("");
  const [receptionAppointmentDate, setReceptionAppointmentDate] = useState("");
  const [receptionAppointmentLoading, setReceptionAppointmentLoading] = useState(false);
  const [receptionAppointmentError, setReceptionAppointmentError] = useState("");
  const [receptionAppointmentMessage, setReceptionAppointmentMessage] = useState("");
  const [cancelAppointment, setCancelAppointment] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSaving, setCancelSaving] = useState(false);

  // Receptionist patient check-in
  const [checkinRows, setCheckinRows] = useState([]);
  const [checkinSearch, setCheckinSearch] = useState("");
  const [checkinDate, setCheckinDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinSavingId, setCheckinSavingId] = useState(null);
  const [checkinError, setCheckinError] = useState("");
  const [checkinMessage, setCheckinMessage] = useState("");


  // Receptionist read-only patient history
  const [receptionHistoryRows, setReceptionHistoryRows] = useState([]);
  const [receptionHistorySearch, setReceptionHistorySearch] = useState("");
  const [receptionHistoryDoctor, setReceptionHistoryDoctor] = useState("");
  const [receptionHistoryFrom, setReceptionHistoryFrom] = useState("");
  const [receptionHistoryTo, setReceptionHistoryTo] = useState("");
  const [receptionHistorySelected, setReceptionHistorySelected] = useState(null);
  const [receptionHistoryLoading, setReceptionHistoryLoading] = useState(false);
  const [receptionHistoryError, setReceptionHistoryError] = useState("");

  // Admin department management state
  const [departments, setDepartments] = useState([]);
  const [departmentSearch, setDepartmentSearch] = useState("");
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentMessage, setDepartmentMessage] = useState("");
  const [departmentError, setDepartmentError] = useState("");
  const [editingDepartmentId, setEditingDepartmentId] = useState(null);
  const [departmentForm, setDepartmentForm] = useState({ department_name: "", description: "" });
  const [patientSearch, setPatientSearch] = useState("");
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientMessage, setPatientMessage] = useState("");
  const [patientError, setPatientError] = useState("");
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [patientForm, setPatientForm] = useState({
    name: "", email: "", phone: "", date_of_birth: "",
    gender: "", blood_group: "", address: ""
  });

  // Admin appointment directory state
  const [adminAppointments, setAdminAppointments] = useState([]);
  const [appointmentSearch, setAppointmentSearch] = useState("");
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState("all");
  const [appointmentDateFilter, setAppointmentDateFilter] = useState("");
  const [appointmentCounts, setAppointmentCounts] = useState({});
  const [appointmentTotal, setAppointmentTotal] = useState(0);
  const [appointmentLoading, setAppointmentLoading] = useState(false);
  const [appointmentError, setAppointmentError] = useState("");

  // Admin leave request directory state
  const [adminLeaves, setAdminLeaves] = useState([]);
  const [leaveSearch, setLeaveSearch] = useState("");
  const [leaveStatusFilter, setLeaveStatusFilter] = useState("all");
  const [leaveCounts, setLeaveCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [leaveTotal, setLeaveTotal] = useState(0);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [leaveMessage, setLeaveMessage] = useState("");

  // Signed-in doctor's profile
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [doctorProfileForm, setDoctorProfileForm] = useState({ name: "", phone: "" });
  const [doctorProfileLoading, setDoctorProfileLoading] = useState(false);
  const [doctorProfileSaving, setDoctorProfileSaving] = useState(false);
  const [doctorProfileError, setDoctorProfileError] = useState("");
  const [doctorProfileMessage, setDoctorProfileMessage] = useState("");

  // Signed-in doctor's weekly availability
  const [myDoctorSchedules, setMyDoctorSchedules] = useState([]);
  const [myScheduleLoading, setMyScheduleLoading] = useState(false);
  const [myScheduleError, setMyScheduleError] = useState("");
  const [availabilityForm, setAvailabilityForm] = useState({ slot_date: new Date().toISOString().slice(0,10), start_time: "09:00", end_time: "13:00", slot_duration: "15" });
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  const [availabilitySlots, setAvailabilitySlots] = useState([]);
  const [emergencyForm, setEmergencyForm] = useState({ from_date: new Date().toISOString().slice(0,10), to_date: new Date().toISOString().slice(0,10), from_time: "", to_time: "", reason: "" });
  const [emergencySaving, setEmergencySaving] = useState(false);
  const [emergencyResult, setEmergencyResult] = useState(null);
  const [receptionProfile, setReceptionProfile] = useState(null);
  const [receptionProfileLoading, setReceptionProfileLoading] = useState(false);

  // Signed-in patient profile (read-only data from the authenticated API).
  const [patientProfile, setPatientProfile] = useState(null);
  const [patientProfileLoading, setPatientProfileLoading] = useState(false);
  const [patientProfileError, setPatientProfileError] = useState("");
  const [patientProfileForm, setPatientProfileForm] = useState({ name: "", email: "", phone: "", address: "", gender: "" });
  const [patientProfileEditing, setPatientProfileEditing] = useState(false);
  const [patientProfileSaving, setPatientProfileSaving] = useState(false);
  const [patientProfileMessage, setPatientProfileMessage] = useState("");

  // Patient appointment booking
  const [patientDepartments, setPatientDepartments] = useState([]);
  const [patientDoctors, setPatientDoctors] = useState([]);
  const [patientSlots, setPatientSlots] = useState([]);

  const [patientBookingForm, setPatientBookingForm] = useState({
    department_id: "",
    doctor_id: "",
    slot_date: "",
    slot_id: ""
  });

  const [patientBookingLoading, setPatientBookingLoading] = useState(false);
  const [patientBookingSaving, setPatientBookingSaving] = useState(false);
  const [patientBookingError, setPatientBookingError] = useState("");
  const [patientBookingMessage, setPatientBookingMessage] = useState("");
  const [patientBookingConfirmation, setPatientBookingConfirmation] = useState(null);

  // Patient appointments
  const [patientAppointments, setPatientAppointments] = useState([]);
  const [patientAppointmentsLoading, setPatientAppointmentsLoading] = useState(false);
  const [patientAppointmentsError, setPatientAppointmentsError] = useState("");
  const [patientCancelId, setPatientCancelId] = useState(null);
  const [patientCancelReason, setPatientCancelReason] = useState("");
  const [patientCancelLoading, setPatientCancelLoading] = useState(false);

  // Patient medical history
  const [patientHistoryRecords, setPatientHistoryRecords] = useState([]);
  const [patientHistoryLoading, setPatientHistoryLoading] = useState(false);
  const [patientHistoryError, setPatientHistoryError] = useState("");

  // Signed-in doctor's appointment directory
  const [myAppointments, setMyAppointments] = useState([]);
  const [myAppointmentSearch, setMyAppointmentSearch] = useState("");
  const [myAppointmentStatus, setMyAppointmentStatus] = useState("all");
  const [myAppointmentDate, setMyAppointmentDate] = useState("");
  const [myAppointmentLoading, setMyAppointmentLoading] = useState(false);
  const [myAppointmentError, setMyAppointmentError] = useState("");

  // Signed-in doctor's patient history
  const [doctorHistoryRecords, setDoctorHistoryRecords] = useState([]);
  const [doctorHistorySearch, setDoctorHistorySearch] = useState("");
  const [doctorHistoryLoading, setDoctorHistoryLoading] = useState(false);
  const [doctorHistoryError, setDoctorHistoryError] = useState("");
  const [selectedHistoryRecord, setSelectedHistoryRecord] = useState(null);


  // Signed-in doctor's consultation editor
  const [doctorConsultations, setDoctorConsultations] = useState([]);
  const [consultationSearch, setConsultationSearch] = useState("");
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [consultationForm, setConsultationForm] = useState({ symptoms: "", diagnosis: "", treatment_plan: "", consultation_notes: "", followup_date: "" });
  const [consultationLoading, setConsultationLoading] = useState(false);
  const [consultationSaving, setConsultationSaving] = useState(false);
  const [consultationError, setConsultationError] = useState("");
  const [consultationMessage, setConsultationMessage] = useState("");


  // Signed-in doctor's leave requests
  const [doctorLeaves, setDoctorLeaves] = useState([]);
  const [doctorLeaveCounts, setDoctorLeaveCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [doctorLeaveForm, setDoctorLeaveForm] = useState({ from_date: "", to_date: "", from_time: "", to_time: "", reason: "" });
  const [doctorLeaveLoading, setDoctorLeaveLoading] = useState(false);
  const [doctorLeaveSaving, setDoctorLeaveSaving] = useState(false);
  const [doctorLeaveError, setDoctorLeaveError] = useState("");
  const [doctorLeaveMessage, setDoctorLeaveMessage] = useState("");

  // Admin doctor schedule management
  const [doctorSchedules, setDoctorSchedules] = useState([]);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ doctor_id: "", working_day: "Monday", start_time: "09:00", end_time: "17:00", slot_duration: 15 });

  const dashboard = Boolean(currentUser);
  const selectedRoleData = roles.find(role => role.name === selectedRole);
  const menuItems = currentUser ? roleMenus[currentUser.role] || [] : [];

  function expireSession() {
    const role = currentUser?.role || "Admin";
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    setCurrentUser(null);
    setSelectedRole(role);
    setIsRegister(false);
    setActiveSection("overview");
    setDoctors([]);
    setUsers([]);
    setReceptionists([]);
    setPatients([]);
    setDashboardSummary(null);
    setDashboardSummaryError("");
    setEmail("");
    setPassword("");
    setMessage("Your session has expired. Please sign in again.");
    setDoctorError("");
    setUserError("");
  }

  async function authorizedFetch(url, options = {}) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      expireSession();
      throw new Error("__SESSION_EXPIRED__");
    }
    return response;
  }

  async function loadAdminAppointments() {
    setAppointmentLoading(true);
    setAppointmentError("");
    try {
      const params = new URLSearchParams();
      if (appointmentSearch.trim()) params.set("search", appointmentSearch.trim());
      if (appointmentStatusFilter && appointmentStatusFilter !== "all") params.set("status", appointmentStatusFilter);
      if (appointmentDateFilter) params.set("appointment_date", appointmentDateFilter);
      const response = await authorizedFetch(`${API_URL}/admin/appointments?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load appointments.");
      setAdminAppointments(Array.isArray(data.appointments) ? data.appointments : []);
      setAppointmentTotal(Number(data.total || 0));
      setAppointmentCounts(data.statuses || {});
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setAppointmentError(error.message || "Unable to connect to the appointment API.");
      setAdminAppointments([]);
      setAppointmentTotal(0);
      setAppointmentCounts({});
    } finally {
      setAppointmentLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "appointments") loadAdminAppointments();
  }, [currentUser, activeSection]);

  async function loadMyDoctorAppointments(searchValue = myAppointmentSearch, statusValue = myAppointmentStatus, dateValue = myAppointmentDate) {
    setMyAppointmentLoading(true);
    setMyAppointmentError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (statusValue !== "all") params.set("status", statusValue);
      if (dateValue) params.set("appointment_date", dateValue);
      const response = await authorizedFetch(`${API_URL}/admin/my-appointments?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your appointments.");
      setMyAppointments(Array.isArray(data.appointments) ? data.appointments : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setMyAppointmentError(error.message || "Unable to connect to your appointments API.");
      setMyAppointments([]);
    } finally { setMyAppointmentLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "appointments") loadMyDoctorAppointments("", "all", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadMyDoctorSchedules() {
    setMyScheduleLoading(true);
    setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-schedules`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your availability.");
      setMyDoctorSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setMyScheduleError(error.message || "Unable to connect to the doctor availability API.");
      setMyDoctorSchedules([]);
    } finally { setMyScheduleLoading(false); }
  }

  async function loadMyDateSlots(slotDate = availabilityForm.slot_date) {
    if (!slotDate) return;
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-date-slots?slot_date=${encodeURIComponent(slotDate)}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load date slots.");
      setAvailabilitySlots(Array.isArray(data) ? data : []);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to load slots."); }
  }

  async function publishMyAvailability(event) {
    event.preventDefault(); setAvailabilitySaving(true); setAvailabilityMessage(""); setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-availability`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ ...availabilityForm, slot_duration: Number(availabilityForm.slot_duration) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to publish availability.");
      setAvailabilityMessage(`${data.message} ${data.created_slots} new slot(s) created.`);
      await loadMyDoctorSchedules(); await loadMyDateSlots();
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to publish availability."); }
    finally { setAvailabilitySaving(false); }
  }

  async function submitEmergencyLeave(event) {
    event.preventDefault(); setEmergencySaving(true); setEmergencyResult(null); setMyScheduleError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-emergency-leave`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(emergencyForm) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to process emergency leave.");
      setEmergencyResult(data); await loadMyDoctorSchedules(); await loadMyDateSlots(); await loadMyDoctorLeaves();
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setMyScheduleError(error.message || "Unable to submit emergency leave."); }
    finally { setEmergencySaving(false); }
  }

  async function loadReceptionistReadOnlyProfile() {
    setReceptionProfileLoading(true);
    try {
      const response = await authorizedFetch(`${API_URL}/admin/reception/my-profile`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load profile."); setReceptionProfile(data);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionProfile({ error: error.message }); }
    finally { setReceptionProfileLoading(false); }
  }

  async function loadMyPatientProfile() {
    setPatientProfileLoading(true);
    setPatientProfileError("");
    try {
      const response = await authorizedFetch(`${API_URL}/auth/my-profile`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your patient profile.");
      setPatientProfile(data);
      setPatientProfileForm({ name: data.name || "", email: data.email || "", phone: data.phone || "", address: data.address || "", gender: data.gender || "" });
      setPatientProfileEditing(false);
      setPatientProfileMessage("");
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientProfile(null);
        setPatientProfileError(error.message || "Unable to connect to the patient profile API.");
      }
    } finally {
      setPatientProfileLoading(false);
    }
  }

  async function saveMyPatientProfile(event) {
    event.preventDefault();
    setPatientProfileSaving(true);
    setPatientProfileError("");
    setPatientProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/auth/my-profile`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: patientProfileForm.name.trim(),
          email: patientProfileForm.email.trim(),
          phone: patientProfileForm.phone.trim() || null,
          address: patientProfileForm.address.trim() || null,
          gender: patientProfileForm.gender || null
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update your profile.");
      setPatientProfile(data);
      setPatientProfileForm({ name: data.name || "", email: data.email || "", phone: data.phone || "", address: data.address || "", gender: data.gender || "" });
      setPatientProfileEditing(false);
      setPatientProfileMessage(data.message || "Profile updated successfully.");
      setCurrentUser(previous => previous ? { ...previous, name: data.name, email: data.email } : previous);
      const savedUser = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...savedUser, name: data.name, email: data.email }));
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientProfileError(error.message || "Unable to update your profile.");
    } finally {
      setPatientProfileSaving(false);
    }
  }

  async function loadPatientDepartments() {
    setPatientBookingLoading(true);
    setPatientBookingError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/departments`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load departments.");
      setPatientDepartments(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load departments.");
    } finally { setPatientBookingLoading(false); }
  }

  async function loadPatientDoctors(departmentId) {
    setPatientBookingError("");
    setPatientDoctors([]);
    setPatientSlots([]);
    setPatientBookingForm(v => ({ ...v, doctor_id: "", slot_id: "" }));
    if (!departmentId) return;
    try {
      const response = await authorizedFetch(`${API_URL}/patient/doctors?department_id=${encodeURIComponent(departmentId)}`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load doctors.");
      setPatientDoctors(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load doctors.");
    }
  }

  async function loadPatientSlots(doctorId, slotDate) {
    setPatientSlots([]);
    setPatientBookingForm(v => ({ ...v, slot_id: "" }));
    setPatientBookingError("");
    if (!doctorId || !slotDate) return;
    setPatientBookingLoading(true);
    try {
      const params = new URLSearchParams({ doctor_id: String(doctorId), slot_date: slotDate });
      const response = await authorizedFetch(`${API_URL}/patient/available-slots?${params.toString()}`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load available slots.");
      setPatientSlots(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to load available slots.");
    } finally { setPatientBookingLoading(false); }
  }

  async function submitPatientBooking(event) {
    event.preventDefault();
    if (!patientBookingForm.slot_id) {
      setPatientBookingError("Please select an available time slot.");
      return;
    }
    setPatientBookingSaving(true);
    setPatientBookingError("");
    setPatientBookingMessage("");
    setPatientBookingConfirmation(null);
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ slot_id: Number(patientBookingForm.slot_id) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to book appointment.");
      setPatientBookingConfirmation(data);
      setPatientBookingMessage(data.message || "Appointment booked successfully.");
      setPatientBookingForm(v => ({ ...v, slot_id: "" }));
      await loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date);
      await loadPatientAppointments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientBookingError(error.message || "Unable to book appointment.");
    } finally { setPatientBookingSaving(false); }
  }

  async function loadPatientAppointments() {
    setPatientAppointmentsLoading(true);
    setPatientAppointmentsError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your appointments.");
      setPatientAppointments(Array.isArray(data.appointments) ? data.appointments : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientAppointments([]);
        setPatientAppointmentsError(error.message || "Unable to load appointments.");
      }
    } finally { setPatientAppointmentsLoading(false); }
  }

  async function cancelPatientAppointment(appointmentId) {
    if (!patientCancelReason.trim() || patientCancelReason.trim().length < 3) {
      setPatientAppointmentsError("Please enter a cancellation reason (at least 3 characters).");
      return;
    }
    setPatientCancelLoading(true);
    setPatientAppointmentsError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/appointments/${appointmentId}/cancel`, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ cancellation_reason: patientCancelReason.trim() })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to cancel appointment.");
      setPatientCancelId(null);
      setPatientCancelReason("");
      await loadPatientAppointments();
      await loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setPatientAppointmentsError(error.message || "Unable to cancel appointment.");
    } finally { setPatientCancelLoading(false); }
  }

  async function loadPatientMedicalHistory() {
    setPatientHistoryLoading(true);
    setPatientHistoryError("");
    try {
      const response = await authorizedFetch(`${API_URL}/patient/medical-history`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load medical history.");
      setPatientHistoryRecords(Array.isArray(data.records) ? data.records : []);
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") {
        setPatientHistoryRecords([]);
        setPatientHistoryError(error.message || "Unable to load medical history.");
      }
    } finally { setPatientHistoryLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "availability") { loadMyDoctorSchedules(); loadMyDateSlots(); }
    if (currentUser?.role === "Receptionist" && activeSection === "profile") loadReceptionistReadOnlyProfile();
    if (currentUser?.role === "Patient" && activeSection === "profile") loadMyPatientProfile();
    if (currentUser?.role === "Patient" && activeSection === "booking") loadPatientDepartments();
    if (currentUser?.role === "Patient" && activeSection === "appointments") loadPatientAppointments();
    if (currentUser?.role === "Patient" && activeSection === "history") loadPatientMedicalHistory();
  }, [currentUser, activeSection]);


  async function loadDoctorPatientHistory(searchValue = doctorHistorySearch) {
    setDoctorHistoryLoading(true); setDoctorHistoryError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/my-patient-history?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patient history.");
      const records = Array.isArray(data.records) ? data.records : [];
      setDoctorHistoryRecords(records);
      setSelectedHistoryRecord(current => current ? records.find(item => item.appointment_id === current.appointment_id) || null : null);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorHistoryError(error.message || "Unable to connect to the patient history API.");
      setDoctorHistoryRecords([]); setSelectedHistoryRecord(null);
    } finally { setDoctorHistoryLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "history") loadDoctorPatientHistory("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);


  async function loadDoctorConsultations(searchValue = consultationSearch) {
    setConsultationLoading(true); setConsultationError(""); setConsultationMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/my-consultations?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load consultations.");
      const records = Array.isArray(data.consultations) ? data.consultations : [];
      setDoctorConsultations(records);
      setSelectedConsultation(current => current ? records.find(item => item.appointment_id === current.appointment_id) || null : null);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setConsultationError(error.message || "Unable to connect to the consultation API."); setDoctorConsultations([]); setSelectedConsultation(null);
    } finally { setConsultationLoading(false); }
  }

  function chooseConsultation(item) {
    setSelectedConsultation(item);
    setConsultationForm({ symptoms: item.symptoms || "", diagnosis: item.diagnosis || "", treatment_plan: item.treatment_plan || "", consultation_notes: item.consultation_notes || "", followup_date: item.followup_date || "" });
    setConsultationMessage(""); setConsultationError("");
  }

  async function saveDoctorConsultation(event) {
    event.preventDefault();
    if (!selectedConsultation) return;
    setConsultationSaving(true); setConsultationError(""); setConsultationMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-consultations/${selectedConsultation.appointment_id}`, { method: "PUT", headers: getAuthHeaders(true), body: JSON.stringify({ ...consultationForm, followup_date: consultationForm.followup_date || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save consultation.");
      setConsultationMessage(data.message || "Consultation saved successfully.");
      await loadDoctorConsultations();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setConsultationError(error.message || "Unable to save consultation.");
    } finally { setConsultationSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "consultations") loadDoctorConsultations("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorProfile() {
    setDoctorProfileLoading(true);
    setDoctorProfileError("");
    setDoctorProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-profile`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load profile.");
      setDoctorProfile(data);
      setDoctorProfileForm({ name: data.name || "", phone: data.phone || "" });
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDoctorProfileError(error.message || "Unable to load profile.");
    } finally { setDoctorProfileLoading(false); }
  }

  async function saveDoctorProfile(event) {
    event.preventDefault();
    if (!doctorProfileForm.name.trim()) { setDoctorProfileError("Enter your name."); return; }
    if (doctorProfileForm.phone && !isValidPhone(doctorProfileForm.phone)) { setDoctorProfileError("Phone number must contain exactly 10 digits."); return; }
    setDoctorProfileSaving(true); setDoctorProfileError(""); setDoctorProfileMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-profile`, {
        method: "PUT", headers: getAuthHeaders(true),
        body: JSON.stringify({ name: doctorProfileForm.name.trim(), phone: doctorProfileForm.phone || null })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update profile.");
      setDoctorProfile(data.profile);
      setDoctorProfileForm({ name: data.profile.name || "", phone: data.profile.phone || "" });
      setCurrentUser(previous => {
        const updated = { ...previous, name: data.profile.name, phone: data.profile.phone };
        localStorage.setItem("user", JSON.stringify(updated));
        return updated;
      });
      setDoctorProfileMessage(data.message || "Profile updated successfully.");
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDoctorProfileError(error.message || "Unable to update profile.");
    } finally { setDoctorProfileSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "profile") loadDoctorProfile();
  }, [currentUser?.role, activeSection]);

  async function loadMyDoctorLeaves() {
    setDoctorLeaveLoading(true); setDoctorLeaveError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your leave requests.");
      setDoctorLeaves(Array.isArray(data.leaves) ? data.leaves : []);
      setDoctorLeaveCounts(data.statuses || { pending: 0, approved: 0, rejected: 0 });
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to connect to the leave API."); setDoctorLeaves([]);
    } finally { setDoctorLeaveLoading(false); }
  }

  async function submitDoctorLeave(event) {
    event.preventDefault(); setDoctorLeaveSaving(true); setDoctorLeaveError(""); setDoctorLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(doctorLeaveForm) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to submit leave request.");
      setDoctorLeaveMessage(data.message || "Leave request submitted.");
      setDoctorLeaveForm({ from_date: "", to_date: "", from_time: "", to_time: "", reason: "" });
      await loadMyDoctorLeaves();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to submit leave request.");
    } finally { setDoctorLeaveSaving(false); }
  }

  async function cancelDoctorLeave(leaveId) {
    if (!window.confirm("Cancel this pending leave request?")) return;
    setDoctorLeaveLoading(true); setDoctorLeaveError(""); setDoctorLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-leaves/${leaveId}`, { method: "DELETE", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to cancel leave request.");
      setDoctorLeaveMessage(data.message || "Leave request cancelled.");
      await loadMyDoctorLeaves();
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorLeaveError(error.message || "Unable to cancel leave request.");
    } finally { setDoctorLeaveLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "leaves") loadMyDoctorLeaves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorSchedules(searchValue = scheduleSearch) {
    setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/schedules?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load doctor schedules.");
      setDoctorSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setScheduleError(error.message || "Unable to connect to the schedule API."); setDoctorSchedules([]);
    } finally { setScheduleLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "schedules") {
      loadDoctorSchedules("");
      if (doctors.length === 0) loadDoctors("");
    }
  }, [currentUser, activeSection]);

  function resetScheduleForm() {
    setScheduleForm({ doctor_id: "", working_day: "Monday", start_time: "09:00", end_time: "17:00", slot_duration: 15 });
    setEditingScheduleId(null);
  }

  function editSchedule(item) {
    setEditingScheduleId(item.schedule_id);
    setScheduleForm({ doctor_id: String(item.doctor_id), working_day: item.working_day, start_time: item.start_time, end_time: item.end_time, slot_duration: item.slot_duration });
    setScheduleMessage(""); setScheduleError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveSchedule(event) {
    event.preventDefault(); setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const payload = { working_day: scheduleForm.working_day, start_time: scheduleForm.start_time, end_time: scheduleForm.end_time, slot_duration: Number(scheduleForm.slot_duration) };
      if (!editingScheduleId) payload.doctor_id = Number(scheduleForm.doctor_id);
      const response = await authorizedFetch(`${API_URL}/admin/schedules${editingScheduleId ? `/${editingScheduleId}` : ""}`, { method: editingScheduleId ? "PUT" : "POST", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save schedule.");
      setScheduleMessage(editingScheduleId ? "Doctor schedule updated successfully." : "Doctor schedule created successfully.");
      resetScheduleForm(); await loadDoctorSchedules("");
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setScheduleError(error.message || "Unable to save schedule."); }
    finally { setScheduleLoading(false); }
  }

  async function deleteSchedule(item) {
    if (!window.confirm(`Delete ${item.doctor_name}'s ${item.working_day} schedule?`)) return;
    setScheduleLoading(true); setScheduleError(""); setScheduleMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/schedules/${item.schedule_id}`, { method: "DELETE", headers: getAuthHeaders() });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Unable to delete schedule.");
      setScheduleMessage("Schedule deleted successfully."); await loadDoctorSchedules("");
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setScheduleError(error.message || "Unable to delete schedule."); }
    finally { setScheduleLoading(false); }
  }

  async function loadAdminLeaves(searchValue = leaveSearch, statusValue = leaveStatusFilter) {
    setLeaveLoading(true);
    setLeaveError("");
    setLeaveMessage("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (statusValue && statusValue !== "all") params.set("status", statusValue);
      const response = await authorizedFetch(`${API_URL}/admin/leaves?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load leave requests.");
      setAdminLeaves(Array.isArray(data.leaves) ? data.leaves : []);
      setLeaveTotal(Number(data.total || 0));
      setLeaveCounts(data.statuses || { pending: 0, approved: 0, rejected: 0 });
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setLeaveError(error.message || "Unable to connect to the leave management API.");
      setAdminLeaves([]); setLeaveTotal(0);
    } finally { setLeaveLoading(false); }
  }

  async function reviewLeave(leaveId, status) {
    const action = status.toLowerCase();
    if (!window.confirm(`Are you sure you want to ${action} this leave request?`)) return;
    setLeaveLoading(true); setLeaveError(""); setLeaveMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/leaves/${leaveId}/status`, {
        method: "PATCH", headers: getAuthHeaders(true), body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} leave request.`);
      setLeaveMessage(data.message || `Leave request ${action}d successfully.`);
      await loadAdminLeaves();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setLeaveError(error.message || "Unable to update leave request.");
    } finally { setLeaveLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "leaves") loadAdminLeaves();
  }, [currentUser, activeSection]);

  function clearForm() {
    setName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setMessage("");
  }

  function openLogin(role) {
    setSelectedRole(role);
    setIsRegister(false);
    clearForm();
  }

  function goBack() {
    setSelectedRole(null);
    setIsRegister(false);
    clearForm();
  }

  async function handleRegister(event) {
    event.preventDefault();
    setMessage("");

    if (!isValidEmail(email)) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (!isValidPhone(phone)) {
      setMessage("Phone number must contain exactly 10 digits.");
      return;
    }
    if (password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), password, phone })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Registration failed.");
      setIsRegister(false);
      clearForm();
      setMessage("Account created successfully. Please sign in.");
    } catch (error) {
      setMessage(error.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Login failed.");
      if (data.role?.toLowerCase() !== selectedRole?.toLowerCase()) {
        throw new Error("This account does not belong to the selected portal.");
      }
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data));
      setCurrentUser(data);
      setActiveSection("overview");
      setSelectedRole(null);
      clearForm();
    } catch (error) {
      setMessage(error.message || "Unable to connect to server.");
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    const confirmed = window.confirm(
      `Are you sure you want to log out of your ${currentUser?.role || "account"}?`
    );
    if (!confirmed) return;
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    setCurrentUser(null);
    setSelectedRole(null);
    setActiveSection("overview");
    setDoctors([]);
    setUsers([]);
    setReceptionists([]);
    setPatients([]);
    setDashboardSummary(null);
    setDashboardSummaryError("");
    clearForm();
  }

  function getAuthHeaders(json = false) {
    const token = localStorage.getItem("access_token");
    return {
      ...(json ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`
    };
  }

  async function loadDepartments(searchValue = departmentSearch) {
    setDepartmentLoading(true);
    setDepartmentError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/departments?${params.toString()}`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load departments.");
      setDepartments(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDepartmentError(error.message || "Unable to connect to the backend.");
      setDepartments([]);
    } finally {
      setDepartmentLoading(false);
    }
  }

  function resetDepartmentForm() {
    setDepartmentForm({ department_name: "", description: "" });
    setEditingDepartmentId(null);
  }

  async function saveDepartment(event) {
    event.preventDefault();
    setDepartmentLoading(true);
    setDepartmentMessage("");
    setDepartmentError("");
    try {
      const editing = editingDepartmentId !== null;
      const response = await authorizedFetch(
        editing ? `${API_URL}/admin/departments/${editingDepartmentId}` : `${API_URL}/admin/departments`,
        {
          method: editing ? "PUT" : "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify(departmentForm)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save department.");
      setDepartmentMessage(editing ? "Department updated successfully." : "Department created successfully.");
      resetDepartmentForm();
      await loadDepartments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDepartmentError(error.message || "Unable to save department.");
    } finally {
      setDepartmentLoading(false);
    }
  }

  function editDepartment(department) {
    setEditingDepartmentId(department.department_id);
    setDepartmentForm({ department_name: department.department_name || "", description: department.description || "" });
    setDepartmentMessage("");
    setDepartmentError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteDepartment(department) {
    if (!window.confirm(`Delete department "${department.department_name}"?`)) return;
    setDepartmentLoading(true);
    setDepartmentMessage("");
    setDepartmentError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/departments/${department.department_id}`, {
        method: "DELETE", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete department.");
      setDepartmentMessage("Department deleted successfully.");
      await loadDepartments();
    } catch (error) {
      if (error.message !== "__SESSION_EXPIRED__") setDepartmentError(error.message || "Unable to delete department.");
    } finally {
      setDepartmentLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "departments") loadDepartments("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctorDashboardSummary() {
    setDoctorDashboardLoading(true);
    setDoctorDashboardError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-dashboard/summary`, {
        method: "GET", headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load your dashboard statistics.");
      setDoctorDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorDashboardError(error.message || "Unable to connect to the doctor dashboard API.");
      setDoctorDashboardSummary(null);
    } finally { setDoctorDashboardLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Doctor" && activeSection === "overview") loadDoctorDashboardSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadReceptionPatients(searchValue = receptionPatientSearch) {
    setReceptionPatientLoading(true);
    setReceptionPatientError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients?${params.toString()}`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patient records.");
      setReceptionPatients(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionPatientError(error.message || "Unable to connect to the patient API.");
      setReceptionPatients([]);
    } finally { setReceptionPatientLoading(false); }
  }

  async function submitReceptionPatient(event) {
    event.preventDefault();
    setReceptionPatientSaving(true);
    setReceptionPatientError("");
    setReceptionPatientMessage("");
    try {
      if (!isValidPhone(receptionPatientForm.phone)) throw new Error("Enter a valid 10-digit phone number.");
      if (!isValidEmail(receptionPatientForm.email)) throw new Error("Enter a valid email address.");
      const payload = { ...receptionPatientForm, date_of_birth: receptionPatientForm.date_of_birth || null, gender: receptionPatientForm.gender || null, blood_group: receptionPatientForm.blood_group || null, address: receptionPatientForm.address.trim() || null };
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to register patient.");
      setReceptionPatientMessage(`Patient registered successfully. Patient ID: ${data.patient_id}. OP number will be assigned when an appointment is booked.`);
      setReceptionPatientForm({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" });
      await loadReceptionPatients("");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionPatientError(error.message || "Unable to register patient.");
    } finally { setReceptionPatientSaving(false); }
  }

  function startReceptionPatientEdit(patient) {
    setReceptionPatientEditing(patient.patient_id);
    setReceptionPatientEditForm({ name: patient.name || "", phone: patient.phone || "", date_of_birth: patient.date_of_birth || "", gender: patient.gender || "", blood_group: patient.blood_group || "", address: patient.address || "" });
    setReceptionPatientDetail(null);
    setReceptionPatientError("");
    setReceptionPatientMessage("");
  }

  async function saveReceptionPatientEdit(event) {
    event.preventDefault();
    if (!receptionPatientEditing) return;
    setReceptionPatientSaving(true); setReceptionPatientError(""); setReceptionPatientMessage("");
    try {
      if (!isValidPhone(receptionPatientEditForm.phone)) throw new Error("Enter a valid 10-digit phone number.");
      const payload = { ...receptionPatientEditForm, date_of_birth: receptionPatientEditForm.date_of_birth || null, gender: receptionPatientEditForm.gender || null, blood_group: receptionPatientEditForm.blood_group || null, address: receptionPatientEditForm.address.trim() || null };
      const response = await authorizedFetch(`${API_URL}/admin/reception/patients/${receptionPatientEditing}`, { method: "PUT", headers: getAuthHeaders(true), body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update patient.");
      setReceptionPatientMessage("Patient details updated successfully."); setReceptionPatientEditing(null);
      await loadReceptionPatients(receptionPatientSearch);
    } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionPatientError(error.message || "Unable to update patient."); }
    finally { setReceptionPatientSaving(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Receptionist" && (activeSection === "register" || activeSection === "patients")) loadReceptionPatients("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadReceptionDashboardSummary() {
    setReceptionDashboardLoading(true);
    setReceptionDashboardError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/my-reception-dashboard/summary`, { method: "GET", headers: getAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load receptionist dashboard statistics.");
      setReceptionDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionDashboardError(error.message || "Unable to connect to the receptionist dashboard API.");
      setReceptionDashboardSummary(null);
    } finally { setReceptionDashboardLoading(false); }
  }

  useEffect(() => {
    if (currentUser?.role === "Receptionist" && activeSection === "overview") loadReceptionDashboardSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDashboardSummary() {
    setDashboardSummaryLoading(true);
    setDashboardSummaryError("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/dashboard/summary`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to load dashboard statistics.");
      }
      setDashboardSummary(data);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDashboardSummaryError(error.message || "Unable to connect to the backend.");
      setDashboardSummary(null);
    } finally {
      setDashboardSummaryLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "overview") {
      loadDashboardSummary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadDoctors(searchValue = doctorSearch) {
    setDoctorLoading(true);
    setDoctorError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(`${API_URL}/admin/doctors?${params.toString()}`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your login session expired. Please log out and sign in again.");
        if (response.status === 403) throw new Error("Only an Admin account can manage doctors.");
        throw new Error(data.detail || "Unable to load doctors.");
      }
      setDoctors(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to connect to the backend.");
      setDoctors([]);
    } finally {
      setDoctorLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "doctors") {
      loadDoctors("");
    }
    // Load only when the Admin opens the Doctors section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function resetDoctorForm() {
    setDoctorForm({ name: "", email: "", password: "", phone: "", department_id: "" });
    setEditingDoctorId(null);
  }

  function updateDoctorField(field, value) {
    setDoctorForm(previous => ({ ...previous, [field]: value }));
  }

  async function submitDoctor(event) {
    event.preventDefault();
    setDoctorError("");
    setDoctorMessage("");

    if (doctorForm.name.trim().length < 2) {
      setDoctorError("Doctor name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(doctorForm.email)) {
      setDoctorError("Enter a valid doctor email address.");
      return;
    }
    if (!isValidPhone(doctorForm.phone)) {
      setDoctorError("Doctor phone number must contain exactly 10 digits.");
      return;
    }

    const departmentId = Number(doctorForm.department_id);
    if (!Number.isInteger(departmentId) || departmentId <= 0) {
      setDoctorError("Enter a valid Department ID from your departments table.");
      return;
    }

    if (!editingDoctorId && doctorForm.password.length < 6) {
      setDoctorError("Doctor password must contain at least 6 characters.");
      return;
    }

    const payload = {
      name: doctorForm.name.trim(),
      email: doctorForm.email.trim().toLowerCase(),
      phone: doctorForm.phone,
      department_id: departmentId
    };
    if (!editingDoctorId) payload.password = doctorForm.password;

    setDoctorLoading(true);
    try {
      const url = editingDoctorId
        ? `${API_URL}/admin/doctors/${editingDoctorId}`
        : `${API_URL}/admin/doctors`;
      const response = await authorizedFetch(url, {
        method: editingDoctorId ? "PUT" : "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save doctor.");

      const successText = editingDoctorId ? "Doctor details updated successfully." : "Doctor account created successfully.";
      resetDoctorForm();
      await loadDoctors("");
      setDoctorMessage(successText);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to save doctor.");
    } finally {
      setDoctorLoading(false);
    }
  }

  function startEditDoctor(doctor) {
    setEditingDoctorId(doctor.user_id);
    setDoctorForm({
      name: doctor.name || "",
      email: doctor.email || "",
      password: "",
      phone: doctor.phone || "",
      department_id: doctor.department_id == null ? "" : String(doctor.department_id)
    });
    setDoctorMessage("");
    setDoctorError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleDoctorStatus(doctor) {
    const action = doctor.is_active ? "deactivate" : "activate";
    if (!window.confirm(`Are you sure you want to ${action} Dr. ${doctor.name}?`)) return;

    setDoctorLoading(true);
    setDoctorError("");
    setDoctorMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(!doctor.is_active) });
      const response = await authorizedFetch(
        `${API_URL}/admin/doctors/${doctor.user_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} doctor.`);
      await loadDoctors();
      setDoctorMessage(data.message || `Doctor ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setDoctorError(error.message || "Unable to update doctor status.");
    } finally {
      setDoctorLoading(false);
    }
  }

  async function loadUsers(searchValue = userSearch, roleValue = userRoleFilter) {
    setUserLoading(true);
    setUserError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      if (roleValue) params.set("role_name", roleValue);
      const response = await authorizedFetch(`${API_URL}/admin/users?${params.toString()}`, {
        method: "GET",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your login session expired. Please sign in again.");
        if (response.status === 403) throw new Error("Only an Admin can manage user accounts.");
        throw new Error(data.detail || "Unable to load user accounts.");
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to connect to the backend.");
      setUsers([]);
    } finally {
      setUserLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "users") {
      loadUsers("", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  async function loadPatients(searchValue = patientSearch) {
    setPatientLoading(true);
    setPatientError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(
        `${API_URL}/admin/patients?${params.toString()}`,
        { method: "GET", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load patients.");
      setPatients(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to connect to the backend.");
      setPatients([]);
    } finally {
      setPatientLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "patients") {
      loadPatients("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function updatePatientField(field, value) {
    setPatientForm(previous => ({ ...previous, [field]: value }));
  }

  function resetPatientForm() {
    setPatientForm({
      name: "", email: "", phone: "", date_of_birth: "",
      gender: "", blood_group: "", address: ""
    });
    setEditingPatientId(null);
  }

  async function submitPatient(event) {
    event.preventDefault();
    setPatientError("");
    setPatientMessage("");

    if (patientForm.name.trim().length < 2) {
      setPatientError("Patient name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(patientForm.email)) {
      setPatientError("Enter a valid email address.");
      return;
    }
    if (patientForm.phone && !isValidPhone(patientForm.phone)) {
      setPatientError("Phone number must contain exactly 10 digits.");
      return;
    }

    const payload = {
      name: patientForm.name.trim(),
      email: patientForm.email.trim().toLowerCase(),
      phone: patientForm.phone || null,
      date_of_birth: patientForm.date_of_birth || null,
      gender: patientForm.gender || null,
      blood_group: patientForm.blood_group || null,
      address: patientForm.address.trim() || null
    };

    setPatientLoading(true);
    try {
      const response = await authorizedFetch(
        `${API_URL}/admin/patients/${editingPatientId}`,
        {
          method: "PUT",
          headers: getAuthHeaders(true),
          body: JSON.stringify(payload)
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to update patient.");
      resetPatientForm();
      await loadPatients("");
      setPatientMessage("Patient details updated successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to update patient.");
    } finally {
      setPatientLoading(false);
    }
  }

  function startEditPatient(patient) {
    setEditingPatientId(patient.patient_id);
    setPatientForm({
      name: patient.name || "",
      email: patient.email || "",
      phone: patient.phone || "",
      date_of_birth: patient.date_of_birth || "",
      gender: patient.gender || "",
      blood_group: patient.blood_group || "",
      address: patient.address || ""
    });
    setPatientError("");
    setPatientMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function togglePatientStatus(patient) {
    const nextStatus = !patient.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${patient.name}'s account?`)) return;

    setPatientLoading(true);
    setPatientError("");
    setPatientMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/patients/${patient.patient_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} patient.`);
      await loadPatients();
      setPatientMessage(data.message || `Patient ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setPatientError(error.message || "Unable to update patient status.");
    } finally {
      setPatientLoading(false);
    }
  }

  function renderPatientManagement() {
    const activeCount = patients.filter(item => item.is_active).length;
    const inactiveCount = patients.length - activeCount;

    return (
      <div className="dashboard-panel user-management-page">
        <div className="user-management-heading">
          <div>
            <span className="eyebrow">ADMIN PORTAL</span>
            <h2>Patient Management</h2>
            <p>View patient accounts and maintain accurate patient details.</p>
          </div>
          <button type="button" className="user-refresh-button"
            onClick={() => loadPatients(patientSearch)} disabled={patientLoading}>↻ Refresh</button>
        </div>

        {patientError && <p className="message user-alert user-alert-error" role="alert">{patientError}</p>}
        {patientMessage && <p className="message user-alert user-alert-success" role="status">✓ {patientMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Patients found</span><strong>{patients.length}</strong><small>Current result set</small></div>
          <div className="user-stat-card"><span>Active</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
        </div>

        <form className="doctor-form" onSubmit={submitPatient}>
          <h3>{editingPatientId ? `Edit Patient #${editingPatientId}` : "Select a patient from the list to edit"}</h3>
          <p className="dashboard-subtitle">Patient accounts are registered through the patient registration or receptionist workflow. This form edits existing records only.</p>

          <label htmlFor="patient-name">Full name</label>
          <input id="patient-name" value={patientForm.name}
            onChange={event => updatePatientField("name", event.target.value)}
            minLength={2} maxLength={120} required disabled={!editingPatientId} />

          <label htmlFor="patient-email">Email address</label>
          <input id="patient-email" type="email" value={patientForm.email}
            onChange={event => updatePatientField("email", event.target.value)}
            required disabled={!editingPatientId} />

          <label htmlFor="patient-phone">Phone number</label>
          <input id="patient-phone" type="tel" inputMode="numeric" maxLength={10}
            value={patientForm.phone}
            onChange={event => updatePatientField("phone", normalizePhone(event.target.value))}
            disabled={!editingPatientId} />

          <label htmlFor="patient-dob">Date of birth</label>
          <input id="patient-dob" type="date" value={patientForm.date_of_birth}
            onChange={event => updatePatientField("date_of_birth", event.target.value)}
            disabled={!editingPatientId} />

          <label htmlFor="patient-gender">Gender</label>
          <select id="patient-gender" value={patientForm.gender}
            onChange={event => updatePatientField("gender", event.target.value)}
            disabled={!editingPatientId}>
            <option value="">Not specified</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          <label htmlFor="patient-blood-group">Blood group</label>
          <select id="patient-blood-group" value={patientForm.blood_group}
            onChange={event => updatePatientField("blood_group", event.target.value)}
            disabled={!editingPatientId}>
            <option value="">Not specified</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(group =>
              <option key={group} value={group}>{group}</option>
            )}
          </select>

          <label htmlFor="patient-address">Address</label>
          <textarea id="patient-address" rows={3} value={patientForm.address}
            onChange={event => updatePatientField("address", event.target.value)}
            disabled={!editingPatientId} />

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={patientLoading || !editingPatientId}>
              {patientLoading ? "Saving..." : "Update Patient"}
            </button>
            {editingPatientId && <button className="back-button" type="button" onClick={resetPatientForm}>Cancel Edit</button>}
          </div>
        </form>

        <div className="user-directory-card">
          <div className="user-directory-title">
            <div><h3>Registered Patients</h3><p>Live records loaded from PostgreSQL. No sample records are generated.</p></div>
            <span className="user-record-count">{patients.length} records</span>
          </div>
          <form className="user-filter-bar" onSubmit={event => { event.preventDefault(); loadPatients(patientSearch); }}>
            <input type="search" placeholder="Search by patient name, email, phone or patient ID"
              value={patientSearch} onChange={event => setPatientSearch(event.target.value)} />
            <button type="submit" className="user-primary-button" disabled={patientLoading}>Search</button>
            <button type="button" className="user-secondary-button" disabled={patientLoading}
              onClick={() => { setPatientSearch(""); loadPatients(""); }}>Reset</button>
          </form>

          {patientLoading && <div className="user-empty-state">Loading patient records...</div>}
          {!patientLoading && patients.length === 0 && !patientError &&
            <div className="user-empty-state"><strong>No patients found</strong><span>There are no patient records matching your search.</span></div>}

          {!patientLoading && patients.length > 0 && (
            <div className="user-table-wrap">
              <table className="user-table">
                <thead><tr><th>Patient</th><th>Contact</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{patients.map(patient => (
                  <tr key={patient.patient_id}>
                    <td><div className="user-identity"><span className="user-avatar">{patient.name?.trim()?.charAt(0)?.toUpperCase() || "P"}</span><div><strong>{patient.name}</strong><small>Patient #{patient.patient_id}</small></div></div></td>
                    <td><div className="user-contact"><span>{patient.email}</span><small>{patient.phone || "No phone number"}</small></div></td>
                    <td><div className="user-contact"><span>{patient.gender || "—"} · {patient.blood_group || "—"}</span><small>DOB: {patient.date_of_birth || "—"}</small></div></td>
                    <td><span className={`user-status-pill ${patient.is_active ? "is-active" : "is-inactive"}`}><i />{patient.is_active ? "Active" : "Inactive"}</span></td>
                    <td><div className="user-action-buttons">
                      <button type="button" className="user-secondary-button" onClick={() => startEditPatient(patient)}>Edit</button>
                      <button type="button" className={patient.is_active ? "user-deactivate-button" : "user-activate-button"}
                        onClick={() => togglePatientStatus(patient)} disabled={patientLoading}>
                        {patient.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function loadReceptionists(searchValue = receptionistSearch) {
    setReceptionistLoading(true);
    setReceptionistError("");
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set("search", searchValue.trim());
      const response = await authorizedFetch(
        `${API_URL}/admin/receptionists?${params.toString()}`,
        { method: "GET", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load receptionists.");
      setReceptionists(Array.isArray(data) ? data : []);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to connect to the backend.");
      setReceptionists([]);
    } finally {
      setReceptionistLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.role === "Admin" && activeSection === "receptionists") {
      loadReceptionists("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, activeSection]);

  function updateReceptionistField(field, value) {
    setReceptionistForm(previous => ({ ...previous, [field]: value }));
  }

  function resetReceptionistForm() {
    setReceptionistForm({
      name: "", email: "", password: "", phone: "",
      employee_code: "", joining_date: ""
    });
    setEditingReceptionistId(null);
  }

  async function submitReceptionist(event) {
    event.preventDefault();
    setReceptionistError("");
    setReceptionistMessage("");

    if (receptionistForm.name.trim().length < 2) {
      setReceptionistError("Receptionist name must contain at least 2 characters.");
      return;
    }
    if (!isValidEmail(receptionistForm.email)) {
      setReceptionistError("Enter a valid email address.");
      return;
    }
    if (!isValidPhone(receptionistForm.phone)) {
      setReceptionistError("Phone number must contain exactly 10 digits.");
      return;
    }
    if (!editingReceptionistId && receptionistForm.password.length < 8) {
      setReceptionistError("Password must contain at least 8 characters.");
      return;
    }
    if (receptionistForm.employee_code.trim().length < 2) {
      setReceptionistError("Enter a valid employee code.");
      return;
    }

    const payload = {
      name: receptionistForm.name.trim(),
      email: receptionistForm.email.trim().toLowerCase(),
      phone: receptionistForm.phone,
      employee_code: receptionistForm.employee_code.trim().toUpperCase(),
      joining_date: receptionistForm.joining_date || null
    };
    if (!editingReceptionistId) payload.password = receptionistForm.password;

    setReceptionistLoading(true);
    try {
      const url = editingReceptionistId
        ? `${API_URL}/admin/receptionists/${editingReceptionistId}`
        : `${API_URL}/admin/receptionists`;
      const response = await authorizedFetch(url, {
        method: editingReceptionistId ? "PUT" : "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save receptionist.");

      const success = editingReceptionistId
        ? "Receptionist details updated successfully."
        : "Receptionist account created successfully.";
      resetReceptionistForm();
      await loadReceptionists("");
      setReceptionistMessage(success);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to save receptionist.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  function startEditReceptionist(receptionist) {
    setEditingReceptionistId(receptionist.receptionist_id);
    setReceptionistForm({
      name: receptionist.name || "",
      email: receptionist.email || "",
      password: "",
      phone: receptionist.phone || "",
      employee_code: receptionist.employee_code || "",
      joining_date: receptionist.joining_date || ""
    });
    setReceptionistError("");
    setReceptionistMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleReceptionistStatus(receptionist) {
    const nextStatus = !receptionist.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${receptionist.name}?`)) return;

    setReceptionistLoading(true);
    setReceptionistError("");
    setReceptionistMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/receptionists/${receptionist.receptionist_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} receptionist.`);
      await loadReceptionists();
      setReceptionistMessage(data.message || `Receptionist ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to update receptionist status.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  async function deleteReceptionist(receptionist) {
    const confirmed = window.confirm(
      `Permanently delete ${receptionist.name}? This cannot be undone. Linked hospital records may prevent deletion.`
    );
    if (!confirmed) return;

    setReceptionistLoading(true);
    setReceptionistError("");
    setReceptionistMessage("");
    try {
      const response = await authorizedFetch(
        `${API_URL}/admin/users/${receptionist.user_id}`,
        { method: "DELETE", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete receptionist.");
      await loadReceptionists();
      setReceptionistMessage(data.message || "Receptionist deleted successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setReceptionistError(error.message || "Unable to delete receptionist.");
    } finally {
      setReceptionistLoading(false);
    }
  }

  function renderReceptionistManagement() {
    const activeCount = receptionists.filter(item => item.is_active).length;
    const inactiveCount = receptionists.length - activeCount;

    return (
      <div className="dashboard-panel">
        <span className="eyebrow">ADMIN PORTAL</span>
        <h2>Receptionist Management</h2>
        <p>Create receptionist accounts and manage existing receptionist records.</p>

        {receptionistError && <p className="message" role="alert">{receptionistError}</p>}
        {receptionistMessage && <p className="message" role="status">{receptionistMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Total receptionists</span><strong>{receptionists.length}</strong><small>Database records</small></div>
          <div className="user-stat-card"><span>Active</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
        </div>

        <form onSubmit={submitReceptionist} className="doctor-form">
          <h3>{editingReceptionistId ? `Edit Receptionist #${editingReceptionistId}` : "Add New Receptionist"}</h3>

          <label htmlFor="receptionist-name">Full name</label>
          <input id="receptionist-name" type="text" value={receptionistForm.name}
            onChange={event => updateReceptionistField("name", event.target.value)}
            minLength={2} maxLength={120} required />

          <label htmlFor="receptionist-email">Email address</label>
          <input id="receptionist-email" type="email" value={receptionistForm.email}
            onChange={event => updateReceptionistField("email", event.target.value)} required />

          {!editingReceptionistId && (
            <>
              <label htmlFor="receptionist-password">Temporary password (minimum 8 characters)</label>
              <input id="receptionist-password" type="password" value={receptionistForm.password}
                onChange={event => updateReceptionistField("password", event.target.value)}
                minLength={8} maxLength={128} required />
            </>
          )}

          <label htmlFor="receptionist-phone">Phone number</label>
          <input id="receptionist-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
            placeholder="10-digit phone number" value={receptionistForm.phone}
            onChange={event => updateReceptionistField("phone", normalizePhone(event.target.value))}
            maxLength={10} minLength={10} required />

          <label htmlFor="receptionist-code">Employee code</label>
          <input id="receptionist-code" type="text" placeholder="Example: REC-001"
            value={receptionistForm.employee_code}
            onChange={event => updateReceptionistField("employee_code", event.target.value.toUpperCase())}
            minLength={2} maxLength={50} required />

          <label htmlFor="receptionist-joining-date">Joining date</label>
          <input id="receptionist-joining-date" type="date" value={receptionistForm.joining_date}
            onChange={event => updateReceptionistField("joining_date", event.target.value)} />

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={receptionistLoading}>
              {receptionistLoading ? "Saving..." : editingReceptionistId ? "Update Receptionist" : "Create Receptionist"}
            </button>
            {editingReceptionistId && (
              <button className="back-button" type="button" onClick={resetReceptionistForm}>Cancel Edit</button>
            )}
          </div>
        </form>

        <div className="doctor-list-section">
          <div className="user-directory-title">
            <div><h3>Registered Receptionists</h3><p>Records loaded from the hospital database.</p></div>
            <button type="button" className="user-refresh-button"
              onClick={() => loadReceptionists(receptionistSearch)} disabled={receptionistLoading}>↻ Refresh</button>
          </div>

          <form className="doctor-search" onSubmit={event => {
            event.preventDefault();
            loadReceptionists(receptionistSearch);
          }}>
            <input type="search" placeholder="Search name, email, phone or employee code"
              value={receptionistSearch} onChange={event => setReceptionistSearch(event.target.value)} />
            <button type="submit" className="back-button" disabled={receptionistLoading}>Search</button>
            <button type="button" className="back-button" disabled={receptionistLoading}
              onClick={() => { setReceptionistSearch(""); loadReceptionists(""); }}>Clear</button>
          </form>

          {receptionistLoading && <p>Loading receptionist records...</p>}
          {!receptionistLoading && receptionists.length === 0 && !receptionistError && (
            <p>No receptionist records found in the database.</p>
          )}

          {receptionists.length > 0 && (
            <div className="doctor-table-wrap">
              <table className="doctor-table">
                <thead><tr>
                  <th>ID</th><th>Name</th><th>Email</th><th>Phone</th>
                  <th>Employee Code</th><th>Joining Date</th><th>Status</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {receptionists.map(item => (
                    <tr key={item.receptionist_id}>
                      <td>{item.receptionist_id}</td>
                      <td>{item.name}</td>
                      <td>{item.email}</td>
                      <td>{item.phone || "—"}</td>
                      <td>{item.employee_code}</td>
                      <td>{item.joining_date || "—"}</td>
                      <td>{item.is_active ? "Active" : "Inactive"}</td>
                      <td>
                        <div className="doctor-row-actions">
                          <button type="button" className="back-button"
                            onClick={() => startEditReceptionist(item)}>Edit</button>
                          <button type="button" className="back-button"
                            onClick={() => toggleReceptionistStatus(item)} disabled={receptionistLoading}>
                            {item.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button type="button" className="user-delete-button"
                            onClick={() => deleteReceptionist(item)} disabled={receptionistLoading}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function changeUserStatus(user) {
    const nextStatus = !user.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${user.name}'s account?`)) return;

    setUserLoading(true);
    setUserError("");
    setUserMessage("");
    try {
      const params = new URLSearchParams({ is_active: String(nextStatus) });
      const response = await authorizedFetch(
        `${API_URL}/admin/users/${user.user_id}/status?${params.toString()}`,
        { method: "PATCH", headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Unable to ${action} account.`);
      await loadUsers();
      setUserMessage(data.message || `Account ${action}d successfully.`);
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to update account status.");
    } finally {
      setUserLoading(false);
    }
  }

  async function deleteUserAccount(user) {
    const confirmed = window.confirm(
      `Permanently delete ${user.name} (${user.role})? This cannot be undone. If the account has linked hospital records, deletion will be blocked.`
    );
    if (!confirmed) return;

    setUserLoading(true);
    setUserError("");
    setUserMessage("");
    try {
      const response = await authorizedFetch(`${API_URL}/admin/users/${user.user_id}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to delete account.");
      await loadUsers();
      setUserMessage(data.message || "Account deleted successfully.");
    } catch (error) {
      if (error.message === "__SESSION_EXPIRED__") return;
      setUserError(error.message || "Unable to delete account.");
    } finally {
      setUserLoading(false);
    }
  }

  function renderUserManagement() {
    const activeCount = users.filter(user => user.is_active).length;
    const inactiveCount = users.length - activeCount;
    const roleCounts = {
      Doctor: users.filter(user => user.role === "Doctor").length,
      Receptionist: users.filter(user => user.role === "Receptionist").length,
      Patient: users.filter(user => user.role === "Patient").length
    };

    return (
      <div className="dashboard-panel user-management-page">
        <div className="user-management-heading">
          <div>
            <span className="eyebrow">ADMINISTRATION</span>
            <h2>User Management</h2>
            <p>Manage hospital accounts, access and account status in one place.</p>
          </div>
          <button type="button" className="user-refresh-button" onClick={() => loadUsers(userSearch, userRoleFilter)} disabled={userLoading}>
            ↻ Refresh
          </button>
        </div>

        {userError && <p className="message user-alert user-alert-error" role="alert">{userError}</p>}
        {userMessage && <p className="message user-alert user-alert-success" role="status">✓ {userMessage}</p>}

        <div className="user-stats-grid">
          <div className="user-stat-card"><span>Total accounts</span><strong>{users.length}</strong><small>All managed roles</small></div>
          <div className="user-stat-card"><span>Active accounts</span><strong>{activeCount}</strong><small>Can sign in</small></div>
          <div className="user-stat-card"><span>Inactive accounts</span><strong>{inactiveCount}</strong><small>Access disabled</small></div>
          <div className="user-stat-card"><span>Doctors / Reception / Patients</span><strong>{roleCounts.Doctor} / {roleCounts.Receptionist} / {roleCounts.Patient}</strong><small>By account type</small></div>
        </div>

        <div className="user-directory-card">
          <div className="user-directory-title">
            <div><h3>Account directory</h3><p>Search, filter and manage existing database accounts.</p></div>
            <span className="user-record-count">{users.length} records</span>
          </div>
          <form className="user-filter-bar" onSubmit={event => { event.preventDefault(); loadUsers(userSearch, userRoleFilter); }}>
            <input type="search" placeholder="Search name, email or phone" value={userSearch} onChange={event => setUserSearch(event.target.value)} />
            <select value={userRoleFilter} onChange={event => { setUserRoleFilter(event.target.value); loadUsers(userSearch, event.target.value); }} aria-label="Filter accounts by role">
              <option value="">All account types</option>
              <option value="Doctor">Doctors</option>
              <option value="Receptionist">Receptionists</option>
              <option value="Patient">Patients</option>
            </select>
            <button type="submit" className="user-primary-button" disabled={userLoading}>Search</button>
            <button type="button" className="user-secondary-button" disabled={userLoading} onClick={() => { setUserSearch(""); setUserRoleFilter(""); loadUsers("", ""); }}>Reset</button>
          </form>

          {userLoading && <div className="user-empty-state">Loading account records...</div>}
          {!userLoading && users.length === 0 && !userError && <div className="user-empty-state"><strong>No accounts found</strong><span>There are no records matching your search.</span></div>}

          {!userLoading && users.length > 0 && (
            <div className="user-table-wrap">
              <table className="user-table">
                <thead><tr><th>Account</th><th>Contact</th><th>Role</th><th>Status</th><th className="user-actions-heading">Actions</th></tr></thead>
                <tbody>{users.map(user => (
                  <tr key={user.user_id}>
                    <td><div className="user-identity"><span className={`user-avatar user-avatar-${user.role.toLowerCase()}`}>{user.name?.trim()?.charAt(0)?.toUpperCase() || "U"}</span><div><strong>{user.name}</strong><small>Account #{user.user_id}</small></div></div></td>
                    <td><div className="user-contact"><span>{user.email}</span><small>{user.phone || "No phone number"}</small></div></td>
                    <td><span className={`user-role-pill user-role-${user.role.toLowerCase()}`}>{user.role}</span></td>
                    <td><span className={`user-status-pill ${user.is_active ? "is-active" : "is-inactive"}`}><i />{user.is_active ? "Active" : "Inactive"}</span></td>
                    <td><div className="user-action-buttons">
                      <button type="button" className={user.is_active ? "user-deactivate-button" : "user-activate-button"} onClick={() => changeUserStatus(user)} disabled={userLoading}>{user.is_active ? "Deactivate" : "Activate"}</button>
                      <button type="button" className="user-delete-button" onClick={() => deleteUserAccount(user)} disabled={userLoading}>Delete</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <p className="user-management-note">For accounts linked to appointments or medical records, permanent deletion may be blocked. Deactivate those accounts to prevent future sign-in while preserving hospital history.</p>
      </div>
    );
  }

  function renderDoctorManagement() {
    return (
      <div className="dashboard-panel">
        <span className="eyebrow">ADMIN PORTAL</span>
        <h2>Doctor Management</h2>
        <p>Add doctors and manage existing doctor accounts stored in the hospital database.</p>

        {doctorError && <p className="message" role="alert">{doctorError}</p>}
        {doctorMessage && <p className="message" role="status">{doctorMessage}</p>}

        <form onSubmit={submitDoctor} className="doctor-form">
          <h3>{editingDoctorId ? `Edit Doctor #${editingDoctorId}` : "Add New Doctor"}</h3>

          <label htmlFor="doctor-name">Doctor name</label>
          <input id="doctor-name" type="text" value={doctorForm.name}
            onChange={event => updateDoctorField("name", event.target.value)}
            minLength={2} maxLength={120} required />

          <label htmlFor="doctor-email">Email address</label>
          <input id="doctor-email" type="email" value={doctorForm.email}
            onChange={event => updateDoctorField("email", event.target.value)}
            autoComplete="off" required />

          {!editingDoctorId && (
            <>
              <label htmlFor="doctor-password">Temporary password (minimum 6 characters)</label>
              <input id="doctor-password" type="password" value={doctorForm.password}
                onChange={event => updateDoctorField("password", event.target.value)}
                minLength={6} maxLength={128} required />
            </>
          )}

          <label htmlFor="doctor-phone">Phone number</label>
          <input id="doctor-phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
            placeholder="10-digit phone number" value={doctorForm.phone}
            onChange={event => updateDoctorField("phone", normalizePhone(event.target.value))}
            maxLength={10} minLength={10} required />

          <label htmlFor="doctor-department">Department ID</label>
          <input id="doctor-department" type="number" min="1" step="1"
            value={doctorForm.department_id}
            onChange={event => updateDoctorField("department_id", event.target.value)}
            placeholder="Enter an existing department ID" required />
          <p className="dashboard-subtitle">
            Use an ID that already exists in your PostgreSQL departments table. No sample departments are created.
          </p>

          <div className="doctor-actions">
            <button className="login-button" type="submit" disabled={doctorLoading}>
              {doctorLoading ? "Saving..." : editingDoctorId ? "Update Doctor" : "Add Doctor"}
            </button>
            {editingDoctorId && (
              <button className="back-button" type="button" onClick={resetDoctorForm}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        <div className="doctor-list-section">
          <h3>Registered Doctors</h3>
          <form className="doctor-search" onSubmit={event => {
            event.preventDefault();
            loadDoctors(doctorSearch);
          }}>
            <input type="search" placeholder="Search by doctor name or email"
              value={doctorSearch} onChange={event => setDoctorSearch(event.target.value)} />
            <button type="submit" className="back-button" disabled={doctorLoading}>Search</button>
            <button type="button" className="back-button" disabled={doctorLoading}
              onClick={() => { setDoctorSearch(""); loadDoctors(""); }}>Clear</button>
          </form>

          {doctorLoading && <p>Loading doctor records...</p>}
          {!doctorLoading && doctors.length === 0 && !doctorError && (
            <p>No doctor records found in the database.</p>
          )}

          {doctors.length > 0 && (
            <div className="doctor-table-wrap">
              <table className="doctor-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map(doctor => (
                    <tr key={doctor.user_id}>
                      <td>{doctor.user_id}</td>
                      <td>{doctor.name}</td>
                      <td>{doctor.email}</td>
                      <td>{doctor.phone || "—"}</td>
                      <td>{doctor.department_name || `ID: ${doctor.department_id ?? "Not assigned"}`}</td>
                      <td>{doctor.is_active ? "Active" : "Inactive"}</td>
                      <td>
                        <div className="doctor-row-actions">
                          <button type="button" className="back-button"
                            onClick={() => startEditDoctor(doctor)}>Edit</button>
                          <button type="button" className="back-button"
                            onClick={() => toggleDoctorStatus(doctor)}
                            disabled={doctorLoading}>
                            {doctor.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  async function loadBookingPatients(searchValue = bookingPatientSearch) {
    setBookingLoading(true); setBookingError("");
    try { const params = new URLSearchParams(); if (searchValue.trim()) params.set("search", searchValue.trim()); const response = await authorizedFetch(`${API_URL}/admin/reception/patients?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load patients."); setBookingPatients(Array.isArray(data) ? data : []); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message || "Unable to load patients."); } finally { setBookingLoading(false); }
  }
  async function loadBookingDepartments() {
    try { const response = await authorizedFetch(`${API_URL}/admin/departments`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load departments."); setBookingDepartments(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); }
  }
  async function loadBookingDoctors(departmentId = bookingForm.department_id) {
    setBookingDoctors([]); setBookingSlots([]); setBookingForm(v => ({ ...v, doctor_id: "", slot_id: "" }));
    try { const params = new URLSearchParams(); if (departmentId) params.set("department_id", departmentId); const response = await authorizedFetch(`${API_URL}/admin/reception/doctors?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load doctors."); setBookingDoctors(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); }
  }
  async function loadBookingSlots(doctorId = bookingForm.doctor_id, slotDate = bookingForm.slot_date) {
    setBookingSlots([]); setBookingForm(v => ({ ...v, slot_id: "" })); if (!doctorId || !slotDate) return; setBookingLoading(true); setBookingError("");
    try { const params = new URLSearchParams({ doctor_id: doctorId, slot_date: slotDate }); const response = await authorizedFetch(`${API_URL}/admin/reception/available-slots?${params}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load available slots."); setBookingSlots(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message); } finally { setBookingLoading(false); }
  }
  async function submitReceptionBooking(event) {
    event.preventDefault(); setBookingSaving(true); setBookingError(""); setBookingMessage(""); setBookingConfirmation(null);
    try { if (!bookingForm.patient_id || !bookingForm.doctor_id || !bookingForm.slot_id) throw new Error("Select a patient, doctor and available time slot."); const response = await authorizedFetch(`${API_URL}/admin/reception/appointments`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ patient_id: Number(bookingForm.patient_id), doctor_id: Number(bookingForm.doctor_id), slot_id: Number(bookingForm.slot_id) }) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to book appointment."); setBookingConfirmation(data); setBookingMessage(data.message || "Appointment booked successfully."); setBookingSlots(items => items.filter(item => String(item.slot_id) !== String(bookingForm.slot_id))); setBookingForm(v => ({ ...v, slot_id: "" })); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setBookingError(error.message || "Unable to book appointment."); } finally { setBookingSaving(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "booking") { loadBookingPatients(""); loadBookingDepartments(); loadBookingDoctors(""); } }, [currentUser, activeSection]);

  async function loadReceptionAppointments(search = receptionAppointmentSearch, status = receptionAppointmentStatus, dateValue = receptionAppointmentDate) {
    setReceptionAppointmentLoading(true); setReceptionAppointmentError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (status) params.set("status", status); if (dateValue) params.set("appointment_date", dateValue); const response = await authorizedFetch(`${API_URL}/admin/reception/appointments?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load appointments."); setReceptionAppointments(Array.isArray(data) ? data : []); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionAppointmentError(error.message || "Unable to load appointments."); } finally { setReceptionAppointmentLoading(false); }
  }
  async function submitReceptionCancellation(event) {
    event.preventDefault(); if (!cancelAppointment) return; setCancelSaving(true); setReceptionAppointmentError(""); setReceptionAppointmentMessage("");
    try { const response = await authorizedFetch(`${API_URL}/admin/reception/appointments/${cancelAppointment.appointment_id}/cancel`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({ cancellation_reason: cancelReason }) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to cancel appointment."); setReceptionAppointmentMessage(data.message || "Appointment cancelled."); setCancelAppointment(null); setCancelReason(""); await loadReceptionAppointments(); } catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionAppointmentError(error.message || "Unable to cancel appointment."); } finally { setCancelSaving(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "appointments") loadReceptionAppointments("", "", ""); }, [currentUser, activeSection]);

  async function loadReceptionCheckins(search = checkinSearch, dateValue = checkinDate) {
    setCheckinLoading(true); setCheckinError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (dateValue) params.set("appointment_date", dateValue); const response = await authorizedFetch(`${API_URL}/admin/reception/checkins?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load check-in list."); setCheckinRows(Array.isArray(data) ? data : []); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setCheckinError(error.message || "Unable to load check-in list."); } finally { setCheckinLoading(false); }
  }
  async function submitReceptionCheckin(appointmentId) {
    setCheckinSavingId(appointmentId); setCheckinError(""); setCheckinMessage("");
    try { const response = await authorizedFetch(`${API_URL}/admin/reception/checkins/${appointmentId}`, { method: "POST", headers: getAuthHeaders(true), body: JSON.stringify({}) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to check in patient."); setCheckinMessage(data.message || "Patient checked in successfully."); await loadReceptionCheckins(); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setCheckinError(error.message || "Unable to check in patient."); } finally { setCheckinSavingId(null); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "checkin") loadReceptionCheckins("", new Date().toISOString().slice(0, 10)); }, [currentUser, activeSection]);


  async function loadReceptionPatientHistory(search = receptionHistorySearch) {
    setReceptionHistoryLoading(true); setReceptionHistoryError("");
    try { const params = new URLSearchParams(); if (search.trim()) params.set("search", search.trim()); if (receptionHistoryDoctor) params.set("doctor_id", receptionHistoryDoctor); if (receptionHistoryFrom) params.set("from_date", receptionHistoryFrom); if (receptionHistoryTo) params.set("to_date", receptionHistoryTo); const response = await authorizedFetch(`${API_URL}/admin/reception/patient-history?${params.toString()}`, { headers: getAuthHeaders() }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Unable to load patient history."); const rows = Array.isArray(data.records) ? data.records : []; setReceptionHistoryRows(rows); setReceptionHistorySelected(current => current ? rows.find(item => item.appointment_id === current.appointment_id) || null : null); }
    catch (error) { if (error.message !== "__SESSION_EXPIRED__") setReceptionHistoryError(error.message || "Unable to load patient history."); } finally { setReceptionHistoryLoading(false); }
  }
  useEffect(() => { if (currentUser?.role === "Receptionist" && activeSection === "history") loadReceptionPatientHistory(""); }, [currentUser, activeSection]);

  function renderDashboardContent() {
    const role = currentUser?.role;
    const currentItem = menuItems.find(item => item.key === activeSection);

    if (activeSection === "overview") {
      return (
        <>
          <div className="section-heading">
            <div>
              <span className="eyebrow">{role?.toUpperCase()} WORKSPACE</span>
              <h2>{role} Dashboard</h2>
              <p className="dashboard-subtitle">{role === "Admin" ? "Live hospital overview from your PostgreSQL database." : "Select a section below to continue."}</p>
            </div>
            {role === "Admin" && (
              <button type="button" className="user-refresh-button"
                onClick={loadDashboardSummary} disabled={dashboardSummaryLoading}>
                {dashboardSummaryLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
            {role === "Doctor" && (
              <button type="button" className="user-refresh-button"
                onClick={loadDoctorDashboardSummary} disabled={doctorDashboardLoading}>
                {doctorDashboardLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
            {role === "Receptionist" && (
              <button type="button" className="user-refresh-button" onClick={loadReceptionDashboardSummary} disabled={receptionDashboardLoading}>
                {receptionDashboardLoading ? "Loading..." : "↻ Refresh"}
              </button>
            )}
          </div>
          {role === "Doctor" && (
            <section className="dashboard-summary-section" aria-label="Doctor statistics">
              {doctorDashboardError && <p className="message user-alert user-alert-error" role="alert">{doctorDashboardError}</p>}
              <div className="user-stats-grid dashboard-summary-grid doctor-summary-grid">
                {[
                  { label: "My Patients", value: doctorDashboardSummary?.total_patients },
                  { label: "Total Appointments", value: doctorDashboardSummary?.total_appointments },
                  { label: "Today's Appointments", value: doctorDashboardSummary?.today_appointments },
                  { label: "Pending Appointments", value: doctorDashboardSummary?.pending_appointments },
                  { label: "Completed Appointments", value: doctorDashboardSummary?.completed_appointments }
                ].map(item => (
                  <div className="user-stat-card" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{doctorDashboardLoading && !doctorDashboardSummary ? "—" : (item.value ?? 0)}</strong>
                    <small>{doctorDashboardLoading && !doctorDashboardSummary ? "Loading database count" : "Your database records"}</small>
                  </div>
                ))}
              </div>
              {!doctorDashboardLoading && !doctorDashboardError && !doctorDashboardSummary && (
                <p className="dashboard-subtitle">Doctor statistics are not available yet. Use Refresh to try again.</p>
              )}
            </section>
          )}
          {role === "Receptionist" && (
            <section className="dashboard-summary-section" aria-label="Receptionist statistics">
              {receptionDashboardError && <p className="message user-alert user-alert-error" role="alert">{receptionDashboardError}</p>}
              <div className="user-stats-grid dashboard-summary-grid doctor-summary-grid">
                {[
                  { label: "Total Bookings", value: receptionDashboardSummary?.total_bookings },
                  { label: "Today's Bookings", value: receptionDashboardSummary?.today_bookings },
                  { label: "Patients Served", value: receptionDashboardSummary?.unique_patients },
                  { label: "Pending Appointments", value: receptionDashboardSummary?.pending_appointments },
                  { label: "Completed Appointments", value: receptionDashboardSummary?.completed_appointments }
                ].map(item => <div className="user-stat-card" key={item.label}><span>{item.label}</span><strong>{receptionDashboardLoading && !receptionDashboardSummary ? "—" : (item.value ?? 0)}</strong><small>{receptionDashboardLoading && !receptionDashboardSummary ? "Loading database count" : "Your recorded bookings"}</small></div>)}
              </div>
              {!receptionDashboardLoading && !receptionDashboardError && !receptionDashboardSummary && <p className="dashboard-subtitle">Receptionist statistics are not available yet. Use Refresh to try again.</p>}
            </section>
          )}
          {role === "Admin" && (
            <section className="dashboard-summary-section" aria-label="Hospital statistics">
              {dashboardSummaryError && <p className="message user-alert user-alert-error" role="alert">{dashboardSummaryError}</p>}
              <div className="user-stats-grid dashboard-summary-grid">
                {[
                  { label: "Total Users", value: dashboardSummary?.total_users },
                  { label: "Doctors", value: dashboardSummary?.total_doctors },
                  { label: "Patients", value: dashboardSummary?.total_patients },
                  { label: "Receptionists", value: dashboardSummary?.total_receptionists },
                  { label: "Departments", value: dashboardSummary?.total_departments },
                  { label: "Appointments", value: dashboardSummary?.total_appointments },
                  { label: "Active Users", value: dashboardSummary?.active_users },
                  { label: "Inactive Users", value: dashboardSummary?.inactive_users }
                ].map(item => (
                  <div className="user-stat-card" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{dashboardSummaryLoading && !dashboardSummary ? "—" : (item.value ?? 0)}</strong>
                    <small>{dashboardSummaryLoading && !dashboardSummary ? "Loading database count" : "Live database count"}</small>
                  </div>
                ))}
              </div>
              {!dashboardSummaryLoading && !dashboardSummaryError && !dashboardSummary && (
                <p className="dashboard-subtitle">Dashboard statistics are not available yet. Use Refresh to try again.</p>
              )}
            </section>
          )}
          <div className="dashboard-grid">
            {menuItems.filter(item => item.key !== "overview").map(item => (
              <button className="dashboard-card" key={item.key}
                onClick={() => setActiveSection(item.key)}>
                <span className="dashboard-card-icon">{item.icon}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
                <span className="card-link">Open section →</span>
              </button>
            ))}
          </div>
        </>
      );
    }

    if (activeSection === "profile" && role === "Doctor") {
      return (
        <div className="management-page doctor-profile-page">
          <div className="section-heading"><div><span className="eyebrow">ACCOUNT SETTINGS</span><h2>My Profile</h2><p>View your doctor account and update your contact details.</p></div></div>
          {doctorProfileLoading ? <div className="management-list-panel">Loading your profile...</div> : (
            <div className="management-form doctor-profile-form">
              <h3>Personal information</h3>
              {doctorProfileError && <div className="form-alert error">{doctorProfileError}</div>}
              {doctorProfileMessage && <div className="form-alert success">{doctorProfileMessage}</div>}
              <form onSubmit={saveDoctorProfile}>
                <div className="form-grid">
                  <label>Full name<input value={doctorProfileForm.name} onChange={e => setDoctorProfileForm(v => ({ ...v, name: e.target.value }))} maxLength={120} required /></label>
                  <label>Email address<input value={doctorProfile?.email || ""} readOnly /></label>
                  <label>Phone number<input value={doctorProfileForm.phone} onChange={e => setDoctorProfileForm(v => ({ ...v, phone: normalizePhone(e.target.value) }))} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" /></label>
                  <label>Department<input value={doctorProfile?.department_name || "Not assigned"} readOnly /></label>
                  <label>Role<input value={doctorProfile?.role || "Doctor"} readOnly /></label>
                  <label>User ID<input value={doctorProfile?.user_id ?? ""} readOnly /></label>
                </div>
                <div className="form-actions"><button type="submit" disabled={doctorProfileSaving}>{doctorProfileSaving ? "Saving..." : "Save changes"}</button></div>
              </form>
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "profile" && role === "Receptionist") {
      return <div className="dashboard-panel"><h2>My Profile</h2><p>Read-only account details. Only an administrator can edit receptionist information.</p>{receptionProfileLoading ? <p>Loading profile...</p> : receptionProfile?.error ? <div className="user-alert user-alert-error">{receptionProfile.error}</div> : <div className="profile-details"><p><strong>Name:</strong> {receptionProfile?.name || currentUser?.name}</p><p><strong>Email:</strong> {receptionProfile?.email || currentUser?.email}</p><p><strong>Phone:</strong> {receptionProfile?.phone || "Not recorded"}</p><p><strong>Employee ID:</strong> {receptionProfile?.employee_code || "Not assigned"}</p><p><strong>Department:</strong> {receptionProfile?.department_name || "Not assigned"}</p><p><strong>Joining date:</strong> {receptionProfile?.joining_date || "Not recorded"}</p><p><strong>User ID:</strong> {receptionProfile?.user_id || currentUser?.user_id}</p></div>}</div>;
    }

    if (role === "Patient" && activeSection === "booking") {
      return (
        <div className="management-page patient-booking-page">
          <div className="section-heading">
            <div><span className="eyebrow">PATIENT SERVICES</span><h2>Book Appointment</h2><p className="dashboard-subtitle">Choose a department, doctor, date and an available time slot.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientDepartments} disabled={patientBookingLoading}>↻ Refresh</button>
          </div>
          {patientBookingError && <div className="user-alert user-alert-error" role="alert">{patientBookingError}</div>}
          {patientBookingMessage && <div className="user-alert user-alert-success" role="status">{patientBookingMessage}</div>}
          {patientBookingConfirmation && (
            <div className="management-list-panel">
              <h3>Booking confirmation</h3>
              <p><strong>OP Number:</strong> {patientBookingConfirmation.op_number}</p>
              <p><strong>Doctor:</strong> {patientBookingConfirmation.doctor_name}</p>
              <p><strong>Date:</strong> {patientBookingConfirmation.appointment_date}</p>
              <p><strong>Time:</strong> {patientBookingConfirmation.start_time} – {patientBookingConfirmation.end_time}</p>
              <p><strong>Status:</strong> {patientBookingConfirmation.status}</p>
            </div>
          )}
          <form className="management-form" onSubmit={submitPatientBooking}>
            <div className="form-grid">
              <label>Department
                <select value={patientBookingForm.department_id} onChange={e => {
                  const value = e.target.value;
                  setPatientBookingForm(v => ({ ...v, department_id: value, doctor_id: "", slot_id: "" }));
                  setPatientDoctors([]); setPatientSlots([]); loadPatientDoctors(value);
                }} required>
                  <option value="">Select department</option>
                  {patientDepartments.map(item => <option key={item.department_id} value={item.department_id}>{item.department_name}</option>)}
                </select>
              </label>
              <label>Doctor
                <select value={patientBookingForm.doctor_id} onChange={e => {
                  const value = e.target.value;
                  setPatientBookingForm(v => ({ ...v, doctor_id: value, slot_id: "" }));
                  setPatientSlots([]);
                  // If the patient selected a date first, fetch slots as soon as a doctor is chosen.
                  if (value && patientBookingForm.slot_date) {
                    loadPatientSlots(value, patientBookingForm.slot_date);
                  }
                }} required disabled={!patientBookingForm.department_id}>
                  <option value="">Select doctor</option>
                  {patientDoctors.map(item => <option key={item.doctor_id} value={item.doctor_id}>{item.doctor_name}</option>)}
                </select>
              </label>
              <label>Appointment date
                <input type="date" min={new Date().toISOString().slice(0, 10)} value={patientBookingForm.slot_date}
                  onChange={e => {
                    const value = e.target.value;
                    setPatientBookingForm(v => ({ ...v, slot_date: value, slot_id: "" }));
                    setPatientSlots([]);
                    if (patientBookingForm.doctor_id && value) loadPatientSlots(patientBookingForm.doctor_id, value);
                  }} required disabled={!patientBookingForm.doctor_id} />
              </label>
            </div>
            <div className="patient-slot-section">
              <div className="patient-slot-heading">
                <div><span className="patient-step-label">STEP 04</span><h3>Available appointment times</h3><p>Select one available time slot to continue.</p></div>
                {patientBookingForm.doctor_id && patientBookingForm.slot_date && <button type="button" className="patient-reload-slots" onClick={() => loadPatientSlots(patientBookingForm.doctor_id, patientBookingForm.slot_date)} disabled={patientBookingLoading}>{patientBookingLoading ? "Checking..." : "↻ Refresh slots"}</button>}
              </div>
              {!patientBookingForm.doctor_id || !patientBookingForm.slot_date ? (
                <div className="patient-slot-empty"><span>◷</span><strong>Choose a doctor and date first</strong><p>Available appointment times will appear here.</p></div>
              ) : patientBookingLoading ? (
                <div className="patient-slot-empty"><span className="patient-loading-dot">◌</span><strong>Checking availability</strong><p>Fetching live slots from the hospital schedule...</p></div>
              ) : patientSlots.length === 0 ? (
                <div className="patient-slot-empty"><span>◷</span><strong>No available slots found</strong><p>There are no open slots for this doctor on this date. Try another date or refresh availability.</p></div>
              ) : (
                <div className="patient-slot-grid">{patientSlots.map(item => (
                  <label key={item.slot_id} className={`patient-slot-card ${String(patientBookingForm.slot_id) === String(item.slot_id) ? "selected" : ""}`}>
                    <input type="radio" name="patient-appointment-slot" value={item.slot_id} checked={String(patientBookingForm.slot_id) === String(item.slot_id)} onChange={e => setPatientBookingForm(v => ({ ...v, slot_id: e.target.value }))} />
                    <span className="patient-slot-check">✓</span><strong>{item.start_time}</strong><small>to {item.end_time}</small>
                  </label>
                ))}</div>
              )}
            </div>
            <div className="patient-booking-footer"><p><strong>Note:</strong> Your appointment is confirmed only after successful booking.</p><button type="submit" className="form-primary-button" disabled={patientBookingSaving || !patientBookingForm.slot_id}>{patientBookingSaving ? "Booking..." : "Confirm Appointment →"}</button></div>
          </form>
        </div>
      );
    }

    if (role === "Patient" && activeSection === "appointments") {
      return (
        <div className="management-page patient-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">PATIENT SERVICES</span><h2>My Appointments</h2><p className="dashboard-subtitle">Appointments associated with your patient account.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientAppointments} disabled={patientAppointmentsLoading}>↻ Refresh</button>
          </div>
          {patientAppointmentsError && <div className="user-alert user-alert-error" role="alert">{patientAppointmentsError}</div>}
          {patientAppointmentsLoading ? <div className="management-list-panel">Loading appointments...</div> :
            patientAppointments.length === 0 ? <div className="management-list-panel">No appointments found.</div> :
            <div className="management-list-panel patient-appointments-card">
              <p className="patient-total-count"><strong>Total appointments:</strong> {patientAppointments.length}</p>
              <div className="table-responsive"><table className="data-table patient-appointments-table">
                <thead><tr><th>OP Number</th><th>Doctor</th><th>Department</th><th>Date</th><th>Time</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{patientAppointments.map(item => <tr key={item.appointment_id}>
                  <td>{item.op_number || "—"}</td><td>{item.doctor_name}</td><td>{item.department_name || "—"}</td>
                  <td>{item.appointment_date}</td><td>{item.start_time} – {item.end_time}</td><td>{item.status}</td>
                  <td>{!["cancelled", "canceled", "completed"].includes(String(item.status || "").toLowerCase()) ?
                    <button type="button" className="back-button" onClick={() => { setPatientCancelId(item.appointment_id); setPatientCancelReason(""); setPatientAppointmentsError(""); }}>Cancel</button> : "—"}</td>
                </tr>)}</tbody>
              </table></div>
              {patientCancelId !== null && <form className="management-form" onSubmit={e => { e.preventDefault(); cancelPatientAppointment(patientCancelId); }}>
                <h3>Cancel appointment #{patientCancelId}</h3>
                <label>Reason for cancellation<textarea value={patientCancelReason} onChange={e => setPatientCancelReason(e.target.value)} minLength={3} maxLength={500} required /></label>
                <div className="form-actions">
                  <button type="submit" className="form-primary-button" disabled={patientCancelLoading}>{patientCancelLoading ? "Cancelling..." : "Confirm cancellation"}</button>
                  <button type="button" className="back-button" onClick={() => setPatientCancelId(null)}>Keep appointment</button>
                </div>
                <p className="dashboard-subtitle">Cancellation is permitted only at least one hour before the appointment.</p>
              </form>}
            </div>}
        </div>
      );
    }

    if (role === "Patient" && activeSection === "history") {
      return (
        <div className="management-page patient-history-page">
          <div className="section-heading"><div><span className="eyebrow">PATIENT RECORDS</span><h2>Medical History</h2><p className="dashboard-subtitle">Consultations and prescriptions recorded for your appointments.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadPatientMedicalHistory} disabled={patientHistoryLoading}>↻ Refresh</button>
          </div>
          {patientHistoryError && <div className="user-alert user-alert-error" role="alert">{patientHistoryError}</div>}
          {patientHistoryLoading ? <div className="management-list-panel">Loading medical history...</div> :
            patientHistoryRecords.length === 0 ? <div className="management-list-panel">No medical history records found.</div> :
            patientHistoryRecords.map(record => <div className="management-list-panel patient-history-card" key={record.appointment_id}>
              <h3>{record.op_number || `Appointment #${record.appointment_id}`}</h3>
              <p><strong>Doctor:</strong> {record.doctor_name}</p>
              <p><strong>Date:</strong> {record.appointment_date} · {record.start_time} – {record.end_time}</p>
              <p><strong>Status:</strong> {record.status}</p>
              {record.has_consultation ? <>
                <p><strong>Symptoms:</strong> {record.symptoms || "Not recorded"}</p>
                <p><strong>Diagnosis:</strong> {record.diagnosis || "Not recorded"}</p>
                <p><strong>Treatment plan:</strong> {record.treatment_plan || "Not recorded"}</p>
                <p><strong>Consultation notes:</strong> {record.consultation_notes || "Not recorded"}</p>
                <p><strong>Follow-up date:</strong> {record.followup_date || "Not scheduled"}</p>
              </> : <p>Consultation details have not been recorded for this appointment.</p>}
              {(record.prescriptions || []).map(prescription => <div key={prescription.prescription_id}>
                <h4>Prescription · {prescription.prescribed_at ? new Date(prescription.prescribed_at).toLocaleString() : "Date not recorded"}</h4>
                <p><strong>Instructions:</strong> {prescription.instructions || "None"}</p>
                {(prescription.items || []).map((item, index) => <p key={index}>{item.medicine_name} — {item.dosage || "Dosage not recorded"}, {item.frequency || "Frequency not recorded"}, {item.duration || "Duration not recorded"}. {item.instructions || ""}</p>)}
              </div>)}
            </div>)}
        </div>
      );
    }

    if (activeSection === "profile" && role === "Patient") {
      return (
        <div className="management-page patient-profile-page">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PATIENT ACCOUNT</span>
              <h2>My Profile</h2>
              <p className="dashboard-subtitle">Manage your contact and personal details securely.</p>
            </div>
            <button type="button" className="user-refresh-button" onClick={loadMyPatientProfile} disabled={patientProfileLoading || patientProfileSaving}>
              {patientProfileLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </div>
          {patientProfileError && <div className="user-alert user-alert-error" role="alert">{patientProfileError}</div>}
          {patientProfileMessage && <div className="user-alert user-alert-success" role="status">{patientProfileMessage}</div>}
          {patientProfileLoading && !patientProfile ? (
            <div className="management-list-panel">Loading your profile...</div>
          ) : patientProfile ? (
            <div className="management-form patient-profile-form">
              <div className="patient-profile-form-heading">
                <div>
                  <h3>Personal information</h3>
                  <p className="dashboard-subtitle">Edit your name, email, phone number, address and gender.</p>
                </div>
                {!patientProfileEditing && (
                  <button type="button" className="user-refresh-button" onClick={() => {
                    setPatientProfileForm({ name: patientProfile.name || "", email: patientProfile.email || "", phone: patientProfile.phone || "", address: patientProfile.address || "", gender: patientProfile.gender || "" });
                    setPatientProfileMessage("");
                    setPatientProfileEditing(true);
                  }}>Edit profile</button>
                )}
              </div>
              <form onSubmit={saveMyPatientProfile}>
                <div className="form-grid">
                  <label>Full name
                    <input value={patientProfileEditing ? patientProfileForm.name : (patientProfile.name || "")} onChange={e => setPatientProfileForm(v => ({ ...v, name: e.target.value }))} readOnly={!patientProfileEditing} required maxLength={120} />
                  </label>
                  <label>Email address
                    <input type="email" value={patientProfileEditing ? patientProfileForm.email : (patientProfile.email || "")} onChange={e => setPatientProfileForm(v => ({ ...v, email: e.target.value }))} readOnly={!patientProfileEditing} required />
                  </label>
                  <label>Phone number
                    <input type="tel" value={patientProfileEditing ? patientProfileForm.phone : (patientProfile.phone || "")} onChange={e => setPatientProfileForm(v => ({ ...v, phone: e.target.value }))} readOnly={!patientProfileEditing} maxLength={30} placeholder="Enter phone number" />
                  </label>
                  <label>Patient ID<input value={patientProfile.patient_id ?? ""} readOnly /></label>
                  <label>User ID<input value={patientProfile.user_id ?? ""} readOnly /></label>
                  <label>Date of birth<input value={patientProfile.date_of_birth || "Not recorded"} readOnly /></label>
                  <label>Gender
                    <select value={patientProfileEditing ? patientProfileForm.gender : (patientProfile.gender || "")} onChange={e => setPatientProfileForm(v => ({ ...v, gender: e.target.value }))} disabled={!patientProfileEditing}>
                      <option value="">Select gender</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </label>
                  <label>Blood group<input value={patientProfile.blood_group || "Not recorded"} readOnly /></label>
                  <label>Account status<input value={patientProfile.is_active ? "Active" : "Inactive"} readOnly /></label>
                  <label className="patient-profile-address">Address
                    <textarea value={patientProfileEditing ? patientProfileForm.address : (patientProfile.address || "")} onChange={e => setPatientProfileForm(v => ({ ...v, address: e.target.value }))} readOnly={!patientProfileEditing} rows={3} placeholder="Enter your address" />
                  </label>
                </div>
                {patientProfileEditing && (
                  <div className="form-actions">
                    <button type="submit" disabled={patientProfileSaving}>{patientProfileSaving ? "Saving..." : "Save changes"}</button>
                    <button type="button" className="back-button" disabled={patientProfileSaving} onClick={() => {
                      setPatientProfileForm({ name: patientProfile.name || "", email: patientProfile.email || "", phone: patientProfile.phone || "", address: patientProfile.address || "", gender: patientProfile.gender || "" });
                      setPatientProfileEditing(false);
                      setPatientProfileError("");
                    }}>Cancel</button>
                  </div>
                )}
              </form>
              <p className="dashboard-subtitle">Patient ID, User ID, date of birth, blood group and account status are protected fields.</p>
            </div>
          ) : !patientProfileLoading && !patientProfileError ? (
            <div className="management-list-panel">No patient profile record was returned for this account.</div>
          ) : null}
        </div>
      );
    }

    if (activeSection === "profile") {
      return (
        <div className="dashboard-panel"><h2>My Profile</h2><div className="profile-details">
          <p><strong>Name:</strong> {currentUser?.name}</p><p><strong>Email:</strong> {currentUser?.email}</p>
          <p><strong>Role:</strong> {currentUser?.role}</p><p><strong>User ID:</strong> {currentUser?.user_id}</p>
        </div></div>
      );
    }

    if (role === "Admin" && activeSection === "users") {
      return renderUserManagement();
    }

    if (role === "Admin" && activeSection === "doctors") {
      return renderDoctorManagement();
    }

    if (role === "Admin" && activeSection === "patients") {
      return renderPatientManagement();
    }

    if (role === "Admin" && activeSection === "receptionists") {
      return renderReceptionistManagement();
    }

    if (role === "Admin" && activeSection === "departments") {
      return (
        <div className="management-page">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ADMINISTRATION</span>
              <h2>Department Management</h2>
              <p className="dashboard-subtitle">Create, update and manage hospital departments stored in the database.</p>
            </div>
            <button type="button" className="user-refresh-button" onClick={() => loadDepartments()} disabled={departmentLoading}>
              {departmentLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </div>

          {departmentMessage && <p className="message user-alert user-alert-success" role="status">{departmentMessage}</p>}
          {departmentError && <p className="message user-alert user-alert-error" role="alert">{departmentError}</p>}

          <form className="management-form department-form" onSubmit={saveDepartment}>
            <h3>{editingDepartmentId ? "Edit Department" : "Add Department"}</h3>
            <div className="form-grid">
              <label>Department Name
                <input type="text" required minLength="2" maxLength="100" value={departmentForm.department_name}
                  onChange={event => setDepartmentForm({ ...departmentForm, department_name: event.target.value })}
                  placeholder="Enter department name" />
              </label>
              <label>Description
                <input type="text" value={departmentForm.description}
                  onChange={event => setDepartmentForm({ ...departmentForm, description: event.target.value })}
                  placeholder="Optional description" />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" disabled={departmentLoading}>{departmentLoading ? "Saving..." : editingDepartmentId ? "Update Department" : "Add Department"}</button>
              {editingDepartmentId && <button type="button" className="back-button" onClick={resetDepartmentForm}>Cancel Edit</button>}
            </div>
          </form>

          <div className="management-list-panel">
            <div className="section-heading">
              <div><h3>Department Directory</h3><p className="dashboard-subtitle">{departments.length} department(s) returned by the database.</p></div>
            </div>
            <div className="management-search-row">
              <input type="search" value={departmentSearch} onChange={event => setDepartmentSearch(event.target.value)}
                placeholder="Search department name" aria-label="Search departments" />
              <button type="button" onClick={() => loadDepartments()} disabled={departmentLoading}>Search</button>
              <button type="button" className="back-button" onClick={() => { setDepartmentSearch(""); loadDepartments(""); }} disabled={departmentLoading}>Clear</button>
            </div>
            {departmentLoading && departments.length === 0 ? <p>Loading departments...</p> : departments.length === 0 ? (
              <div className="empty-state"><h3>No departments found</h3><p>No department records were returned. Add a department using the form above.</p></div>
            ) : (
              <div className="table-responsive"><table className="management-table">
                <thead><tr><th>ID</th><th>Department</th><th>Description</th><th>Doctors</th><th>Actions</th></tr></thead>
                <tbody>{departments.map(department => (
                  <tr key={department.department_id}>
                    <td>{department.department_id}</td><td><strong>{department.department_name}</strong></td>
                    <td>{department.description || "—"}</td><td>{department.doctor_count ?? 0}</td>
                    <td><div className="table-actions">
                      <button type="button" onClick={() => editDepartment(department)}>Edit</button>
                      <button type="button" className="danger-button" onClick={() => deleteDepartment(department)} disabled={departmentLoading}>Delete</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "appointments") {
      return (
        <div className="doctor-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL WORKSPACE</span><h2>My Appointments</h2><p className="dashboard-subtitle">View appointments assigned to your doctor account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadMyDoctorAppointments()} disabled={myAppointmentLoading}>{myAppointmentLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {myAppointmentError && <div className="user-alert user-alert-error" role="alert">{myAppointmentError}</div>}
          <section className="doctor-appointments-card">
            <form className="doctor-appointment-filters" onSubmit={event => { event.preventDefault(); loadMyDoctorAppointments(); }}>
              <input type="search" value={myAppointmentSearch} onChange={event => setMyAppointmentSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID" aria-label="Search appointments" />
              <select value={myAppointmentStatus} onChange={event => setMyAppointmentStatus(event.target.value)} aria-label="Filter appointment status"><option value="all">All statuses</option><option value="Pending">Pending</option><option value="Booked">Booked</option><option value="Confirmed">Confirmed</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select>
              <input type="date" value={myAppointmentDate} onChange={event => setMyAppointmentDate(event.target.value)} aria-label="Filter appointment date" />
              <button type="submit" className="user-primary-button" disabled={myAppointmentLoading}>Apply</button>
              <button type="button" className="user-secondary-button" disabled={myAppointmentLoading} onClick={() => { setMyAppointmentSearch(""); setMyAppointmentStatus("all"); setMyAppointmentDate(""); loadMyDoctorAppointments("", "all", ""); }}>Clear</button>
            </form>
            <div className="doctor-appointments-heading"><div><h3>Assigned appointments</h3><p>{myAppointments.length} record(s) returned from the database.</p></div><span>{myAppointments.length} records</span></div>
            <div className="doctor-appointments-table-wrap"><table className="doctor-appointments-table"><thead><tr><th>APPOINTMENT</th><th>PATIENT</th><th>OP NUMBER</th><th>DATE</th><th>TIME</th><th>STATUS</th></tr></thead><tbody>
              {myAppointmentLoading && myAppointments.length === 0 ? <tr><td colSpan="6">Loading your appointments...</td></tr> : myAppointments.length === 0 ? <tr><td colSpan="6"><div className="doctor-appointments-empty"><strong>No appointments found</strong><p>No appointment records match your account and selected filters.</p></div></td></tr> : myAppointments.map(item => <tr key={item.appointment_id}><td><strong>APT-{item.appointment_id}</strong></td><td><strong>{item.patient_name}</strong><small>Patient ID: {item.patient_id}{item.patient_phone ? ` · ${item.patient_phone}` : ""}</small></td><td>{item.op_number || "—"}</td><td>{item.appointment_date || "—"}</td><td>{item.start_time || "—"}{item.end_time ? ` – ${item.end_time}` : ""}</td><td><span className={`appointment-status-pill ${String(item.status || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{item.status || "Unknown"}</span></td></tr>)}
            </tbody></table></div>
          </section>
        </div>
      );
    }


    if (role === "Doctor" && activeSection === "history") {
      return (
        <div className="doctor-history-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL RECORDS</span><h2>Patient History</h2><p className="dashboard-subtitle">View patient details and consultation records from appointments assigned to your account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorPatientHistory()} disabled={doctorHistoryLoading}>{doctorHistoryLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {doctorHistoryError && <div className="user-alert user-alert-error" role="alert">{doctorHistoryError}</div>}
          <section className="doctor-history-card">
            <form className="doctor-history-search" onSubmit={event => { event.preventDefault(); loadDoctorPatientHistory(); }}><input type="search" value={doctorHistorySearch} onChange={event => setDoctorHistorySearch(event.target.value)} placeholder="Search patient name, patient ID or OP number" aria-label="Search patient history"/><button type="submit" className="user-primary-button" disabled={doctorHistoryLoading}>Search</button><button type="button" className="user-secondary-button" disabled={doctorHistoryLoading} onClick={() => { setDoctorHistorySearch(""); setSelectedHistoryRecord(null); loadDoctorPatientHistory(""); }}>Clear</button></form>
            <div className="doctor-history-layout">
              <div className="doctor-history-list"><div className="doctor-appointments-heading"><div><h3>My patients</h3><p>{doctorHistoryRecords.length} appointment history record(s) found.</p></div><span>{doctorHistoryRecords.length} records</span></div>
                {doctorHistoryLoading && doctorHistoryRecords.length === 0 ? <p className="doctor-history-empty">Loading patient history...</p> : doctorHistoryRecords.length === 0 ? <p className="doctor-history-empty">No patient history records found for your appointments.</p> : doctorHistoryRecords.map(item => <button type="button" key={item.appointment_id} className={`doctor-history-row ${selectedHistoryRecord?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => setSelectedHistoryRecord(item)}><span className="doctor-history-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span className="doctor-history-row-main"><strong>{item.patient_name}</strong><small>Patient #{item.patient_id} · {item.op_number || "No OP number"}</small><small>{item.appointment_date || "Date unavailable"} · {item.status || "Unknown status"}</small></span><span className="doctor-history-arrow">›</span></button>)}
              </div>
              <div className="doctor-history-detail">
                {!selectedHistoryRecord ? <div className="doctor-history-empty"><strong>Select a patient record</strong><p>Choose a patient from the list to view available details and consultation history.</p></div> : <><div className="doctor-history-detail-heading"><div><span className="eyebrow">PATIENT RECORD</span><h3>{selectedHistoryRecord.patient_name}</h3><p>Patient ID: {selectedHistoryRecord.patient_id} · {selectedHistoryRecord.op_number || "No OP number"}</p></div><span className="appointment-status-pill">{selectedHistoryRecord.status || "Unknown"}</span></div><div className="doctor-history-facts"><div><small>Date of birth</small><strong>{selectedHistoryRecord.date_of_birth || "Not recorded"}</strong></div><div><small>Gender</small><strong>{selectedHistoryRecord.gender || "Not recorded"}</strong></div><div><small>Blood group</small><strong>{selectedHistoryRecord.blood_group || "Not recorded"}</strong></div><div><small>Phone</small><strong>{selectedHistoryRecord.patient_phone || "Not recorded"}</strong></div><div><small>Appointment date</small><strong>{selectedHistoryRecord.appointment_date || "Not recorded"}</strong></div><div><small>Appointment time</small><strong>{selectedHistoryRecord.start_time || "Not recorded"}</strong></div></div><div className="doctor-history-clinical"><h4>Consultation details</h4>{!selectedHistoryRecord.has_consultation ? <p>No consultation has been recorded for this appointment.</p> : <><div><small>Symptoms</small><p>{selectedHistoryRecord.symptoms || "Not recorded"}</p></div><div><small>Diagnosis</small><p>{selectedHistoryRecord.diagnosis || "Not recorded"}</p></div><div><small>Treatment plan</small><p>{selectedHistoryRecord.treatment_plan || "Not recorded"}</p></div><div><small>Consultation notes</small><p>{selectedHistoryRecord.consultation_notes || "Not recorded"}</p></div><div><small>Follow-up date</small><p>{selectedHistoryRecord.followup_date || "Not scheduled"}</p></div></>}</div></>}
              </div>
            </div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "schedules") {
      const activeDoctors = doctors.filter(item => item.is_active);
      return (
        <div className="schedule-management-page">
          <div className="section-heading"><div><span className="eyebrow">CLINICAL OPERATIONS</span><h2>Doctor Schedule Management</h2><p className="dashboard-subtitle">Configure weekly consultation hours for active doctors.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorSchedules()} disabled={scheduleLoading}>{scheduleLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {scheduleError && <div className="user-alert user-alert-error" role="alert">{scheduleError}</div>}
          {scheduleMessage && <div className="user-alert user-alert-success" role="status">{scheduleMessage}</div>}
          <form className="schedule-form" onSubmit={saveSchedule}>
            <div className="schedule-form-heading"><div><h3>{editingScheduleId ? "Edit Doctor Schedule" : "Create Doctor Schedule"}</h3><p>Set the weekly day, consultation hours and appointment slot length.</p></div><span className="schedule-form-icon">◷</span></div>
            <div className="schedule-form-grid">
              <label>Doctor<select required value={scheduleForm.doctor_id} disabled={Boolean(editingScheduleId)} onChange={e => setScheduleForm({ ...scheduleForm, doctor_id: e.target.value })}><option value="">Select a doctor</option>{activeDoctors.map(d => <option key={d.user_id} value={d.user_id}>{d.name} · {d.department_name || "No department"}</option>)}</select></label>
              <label>Working Day<select value={scheduleForm.working_day} onChange={e => setScheduleForm({ ...scheduleForm, working_day: e.target.value })}>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day => <option key={day}>{day}</option>)}</select></label>
              <label>Start Time<input type="time" required value={scheduleForm.start_time} onChange={e => setScheduleForm({ ...scheduleForm, start_time: e.target.value })}/></label>
              <label>End Time<input type="time" required value={scheduleForm.end_time} onChange={e => setScheduleForm({ ...scheduleForm, end_time: e.target.value })}/></label>
              <label>Slot Duration<select value={scheduleForm.slot_duration} onChange={e => setScheduleForm({ ...scheduleForm, slot_duration: Number(e.target.value) })}>{[10,15,20,30,45,60].map(n => <option key={n} value={n}>{n} minutes</option>)}</select></label>
            </div>
            <div className="schedule-form-actions"><button type="submit" className="user-primary-button" disabled={scheduleLoading || (!editingScheduleId && activeDoctors.length === 0)}>{scheduleLoading ? "Saving..." : editingScheduleId ? "Update Schedule" : "Add Schedule"}</button>{editingScheduleId && <button type="button" className="user-secondary-button" onClick={resetScheduleForm}>Cancel</button>}</div>
            {!editingScheduleId && activeDoctors.length === 0 && <p className="schedule-help">No active doctors are available. Add or activate a doctor first.</p>}
          </form>
          <section className="schedule-directory-card"><div className="schedule-directory-heading"><div><h3>Weekly Doctor Schedules</h3><p>{doctorSchedules.length} schedule(s) returned from PostgreSQL.</p></div><span className="schedule-count">{doctorSchedules.length} records</span></div>
            <form className="schedule-search-row" onSubmit={e => { e.preventDefault(); loadDoctorSchedules(); }}><input type="search" value={scheduleSearch} onChange={e => setScheduleSearch(e.target.value)} placeholder="Search doctor name or email"/><button type="submit" className="user-primary-button" disabled={scheduleLoading}>Search</button><button type="button" className="user-secondary-button" disabled={scheduleLoading} onClick={() => { setScheduleSearch(""); loadDoctorSchedules(""); }}>Clear</button></form>
            <div className="schedule-table-wrap"><table className="schedule-table"><thead><tr><th>DOCTOR</th><th>DEPARTMENT</th><th>WORKING DAY</th><th>CONSULTATION HOURS</th><th>SLOT LENGTH</th><th>ACTIONS</th></tr></thead><tbody>{scheduleLoading && doctorSchedules.length === 0 ? <tr><td colSpan="6">Loading schedules...</td></tr> : doctorSchedules.length === 0 ? <tr><td colSpan="6"><div className="schedule-empty"><strong>No schedules found</strong><p>There are no matching schedule records in the database.</p></div></td></tr> : doctorSchedules.map(item => <tr key={item.schedule_id}><td><strong>{item.doctor_name}</strong><small>{item.doctor_email}</small></td><td>{item.department_name || "—"}</td><td><span className="schedule-day-pill">{item.working_day}</span></td><td>{item.start_time} – {item.end_time}</td><td>{item.slot_duration} min</td><td><div className="schedule-actions"><button type="button" onClick={() => editSchedule(item)}>Edit</button><button type="button" className="danger-button" disabled={scheduleLoading} onClick={() => deleteSchedule(item)}>Delete</button></div></td></tr>)}</tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "availability") {
      return (
        <div className="doctor-availability-page">
          <div className="section-heading"><div><span className="eyebrow">DOCTOR PORTAL</span><h2>My Availability</h2><p className="dashboard-subtitle">Publish date-specific appointment slots directly. No administrator approval is required.</p></div><button type="button" className="user-refresh-button" onClick={() => { loadMyDoctorSchedules(); loadMyDateSlots(); }} disabled={myScheduleLoading}>↻ Refresh</button></div>
          {myScheduleError && <div className="user-alert user-alert-error" role="alert">{myScheduleError}</div>}
          {availabilityMessage && <div className="user-alert user-alert-success" role="status">{availabilityMessage}</div>}
          <section className="doctor-availability-card"><div className="doctor-availability-heading"><div><h3>Publish available hours</h3><p>Slots become bookable by reception immediately after publishing.</p></div></div>
            <form className="carepoint-availability-form" onSubmit={publishMyAvailability}>
              <label>Available date<input type="date" min={new Date().toISOString().slice(0,10)} value={availabilityForm.slot_date} onChange={e => {setAvailabilityForm(v => ({...v,slot_date:e.target.value})); loadMyDateSlots(e.target.value);}} required /></label>
              <label>Start time<input type="time" value={availabilityForm.start_time} onChange={e => setAvailabilityForm(v => ({...v,start_time:e.target.value}))} required /></label>
              <label>End time<input type="time" value={availabilityForm.end_time} onChange={e => setAvailabilityForm(v => ({...v,end_time:e.target.value}))} required /></label>
              <label>Slot duration<select value={availabilityForm.slot_duration} onChange={e => setAvailabilityForm(v => ({...v,slot_duration:e.target.value}))}><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label>
              <button className="user-primary-button" type="submit" disabled={availabilitySaving}>{availabilitySaving ? "Publishing..." : "Publish availability"}</button>
            </form>
          </section>
          <section className="doctor-availability-card"><div className="doctor-availability-heading"><div><h3>Slots for selected date</h3><p>Booked and blocked slots are not available for new bookings.</p></div><span className="schedule-count">{availabilitySlots.filter(x => x.is_available).length} available</span></div>
            <div className="carepoint-slot-list">{availabilitySlots.length === 0 ? <p className="doctor-availability-empty">No slots published for this date.</p> : availabilitySlots.map(slot => <span key={slot.slot_id} className={`carepoint-slot-pill ${slot.is_available ? "is-open" : "is-closed"}`}>{slot.start_time}–{slot.end_time} · {slot.is_available ? "Available" : "Booked / blocked"}</span>)}</div>
          </section>
          <section className="doctor-availability-card carepoint-emergency-card"><div className="doctor-availability-heading"><div><h3>Emergency leave</h3><p>Required reason. The system will transfer affected appointments to a free same-department doctor at the same time. If none exists, the appointment is cancelled and the patient receives a rescheduling message.</p></div></div>
            <form className="carepoint-availability-form" onSubmit={submitEmergencyLeave}><label>From date<input type="date" min={new Date().toISOString().slice(0,10)} value={emergencyForm.from_date} onChange={e => setEmergencyForm(v => ({...v,from_date:e.target.value,to_date:v.to_date && v.to_date < e.target.value ? e.target.value : v.to_date}))} required /></label><label>To date<input type="date" min={emergencyForm.from_date} value={emergencyForm.to_date} onChange={e => setEmergencyForm(v => ({...v,to_date:e.target.value}))} required /></label><label>From time (optional)<input type="time" value={emergencyForm.from_time} onChange={e => setEmergencyForm(v => ({...v,from_time:e.target.value}))} /></label><label>To time (optional)<input type="time" value={emergencyForm.to_time} onChange={e => setEmergencyForm(v => ({...v,to_time:e.target.value}))} /></label><p className="carepoint-wide-field">Leave both times empty for full-day leave. For partial-day leave, enter both times.</p><label className="carepoint-wide-field">Emergency reason<textarea rows="3" minLength="5" maxLength="1000" value={emergencyForm.reason} onChange={e => setEmergencyForm(v => ({...v,reason:e.target.value}))} placeholder="Explain the emergency reason" required /></label><button className="user-primary-button" type="submit" disabled={emergencySaving || emergencyForm.reason.trim().length < 5 || Boolean(emergencyForm.from_time) !== Boolean(emergencyForm.to_time) || (emergencyForm.from_time && emergencyForm.to_time <= emergencyForm.from_time)}>{emergencySaving ? "Processing..." : "Submit emergency leave"}</button></form>
            {emergencyResult && <div className="user-alert user-alert-success"><strong>Emergency leave processed.</strong><p>Reassigned: {emergencyResult.reassigned_count} · Cancelled: {emergencyResult.cancelled_count}</p>{(emergencyResult.cancelled || []).map(item => <p key={item.appointment_id}>{item.op_number}: {item.patient_message}</p>)}</div>}
          </section>
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "consultations") {
      return (
        <div className="doctor-consultations-page">
          <div className="section-heading"><div><span className="eyebrow">DOCTOR PORTAL</span><h2>Consultations</h2><p className="dashboard-subtitle">Create and update consultation records for appointments assigned to you.</p></div><button type="button" className="user-refresh-button" onClick={() => loadDoctorConsultations()} disabled={consultationLoading}>{consultationLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {consultationError && <div className="user-alert user-alert-error" role="alert">{consultationError}</div>}{consultationMessage && <div className="user-alert user-alert-success" role="status">{consultationMessage}</div>}
          <section className="doctor-consultation-card"><div className="doctor-consultation-card-heading"><div><h3>Assigned Appointments</h3><p>Select an appointment to enter or update its consultation.</p></div><span>{doctorConsultations.length} records</span></div>
            <form className="doctor-consultation-search" onSubmit={e => {e.preventDefault(); loadDoctorConsultations();}}><input type="search" value={consultationSearch} onChange={e => setConsultationSearch(e.target.value)} placeholder="Search patient, OP number or appointment ID"/><button className="user-primary-button" type="submit" disabled={consultationLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => {setConsultationSearch(""); loadDoctorConsultations("");}}>Clear</button></form>
            <div className="doctor-consultation-list">{consultationLoading && doctorConsultations.length === 0 ? <p className="doctor-consultation-empty">Loading assigned appointments...</p> : doctorConsultations.length === 0 ? <p className="doctor-consultation-empty">No appointments are assigned to your account.</p> : doctorConsultations.map(item => <button type="button" key={item.appointment_id} className={`doctor-consultation-item ${selectedConsultation?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => chooseConsultation(item)}><span className="doctor-consultation-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span><strong>{item.patient_name}</strong><small>{item.op_number || `APT-${item.appointment_id}`} · {item.appointment_date || "Date unavailable"}</small><small>{item.diagnosis ? `Diagnosis: ${item.diagnosis}` : "Consultation not recorded"}</small></span><span className="doctor-consultation-select">{selectedConsultation?.appointment_id === item.appointment_id ? "Selected" : "Open"}</span></button>)}</div>
          </section>
          {selectedConsultation && <form className="doctor-consultation-editor" onSubmit={saveDoctorConsultation}><div><span className="eyebrow">CONSULTATION RECORD</span><h3>{selectedConsultation.patient_name}</h3><p>Patient ID: {selectedConsultation.patient_id} · {selectedConsultation.op_number || `APT-${selectedConsultation.appointment_id}`} · {selectedConsultation.appointment_date}</p></div>
            <div className="doctor-consultation-fields"><label>Symptoms<textarea rows="3" value={consultationForm.symptoms} onChange={e => setConsultationForm({...consultationForm,symptoms:e.target.value})} placeholder="Record patient-reported symptoms"/></label><label>Diagnosis<textarea rows="3" value={consultationForm.diagnosis} onChange={e => setConsultationForm({...consultationForm,diagnosis:e.target.value})} placeholder="Enter clinical diagnosis"/></label><label>Treatment Plan<textarea rows="3" value={consultationForm.treatment_plan} onChange={e => setConsultationForm({...consultationForm,treatment_plan:e.target.value})} placeholder="Enter treatment and recommendations"/></label><label>Consultation Notes<textarea rows="3" value={consultationForm.consultation_notes} onChange={e => setConsultationForm({...consultationForm,consultation_notes:e.target.value})} placeholder="Additional consultation notes"/></label><label>Follow-up Date<input type="date" value={consultationForm.followup_date} onChange={e => setConsultationForm({...consultationForm,followup_date:e.target.value})}/></label></div>
            <div className="doctor-consultation-actions"><button className="user-primary-button" type="submit" disabled={consultationSaving}>{consultationSaving ? "Saving..." : selectedConsultation.consultation_id ? "Update Consultation" : "Save Consultation"}</button><button className="user-secondary-button" type="button" onClick={() => {setSelectedConsultation(null);setConsultationForm({symptoms:"",diagnosis:"",treatment_plan:"",consultation_notes:"",followup_date:""});}}>Close</button></div>
          </form>}
        </div>
      );
    }

    if (role === "Doctor" && activeSection === "leaves") {
      return (
        <div className="doctor-leave-page">
          <div className="section-heading"><div><span className="eyebrow">STAFF SELF-SERVICE</span><h2>Apply for Leave</h2><p className="dashboard-subtitle">Submit leave dates and track the review status of your requests.</p></div><button type="button" className="user-refresh-button" onClick={loadMyDoctorLeaves} disabled={doctorLeaveLoading}>{doctorLeaveLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {doctorLeaveError && <div className="user-alert user-alert-error" role="alert">{doctorLeaveError}</div>}
          {doctorLeaveMessage && <div className="user-alert user-alert-success" role="status">{doctorLeaveMessage}</div>}
          <div className="doctor-leave-stats">
            <article><small>Total Requests</small><strong>{doctorLeaves.length}</strong></article>
            <article><small>Pending</small><strong>{doctorLeaveCounts.pending || 0}</strong></article>
            <article><small>Approved</small><strong>{doctorLeaveCounts.approved || 0}</strong></article>
            <article><small>Rejected</small><strong>{doctorLeaveCounts.rejected || 0}</strong></article>
          </div>
          <form className="doctor-leave-form" onSubmit={submitDoctorLeave}>
            <div><span className="eyebrow">NEW REQUEST</span><h3>Leave Details</h3><p>Leave both times empty for full-day leave. Enter both times for partial-day leave. Requests follow the existing review workflow.</p></div>
            <div className="doctor-leave-fields">
              <label>From Date<input type="date" required min={new Date().toISOString().slice(0,10)} value={doctorLeaveForm.from_date} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, from_date: e.target.value })}/></label>
              <label>To Date<input type="date" required min={doctorLeaveForm.from_date || new Date().toISOString().slice(0,10)} value={doctorLeaveForm.to_date} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, to_date: e.target.value })}/></label>
              <label>From Time (optional)<input type="time" value={doctorLeaveForm.from_time} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, from_time: e.target.value })}/></label>
              <label>To Time (optional)<input type="time" value={doctorLeaveForm.to_time} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, to_time: e.target.value })}/></label>
              <label className="doctor-leave-reason">Reason<textarea required minLength="5" maxLength="1000" rows="3" value={doctorLeaveForm.reason} onChange={e => setDoctorLeaveForm({ ...doctorLeaveForm, reason: e.target.value })} placeholder="Enter the reason for your leave"/></label>
            </div>
            <button type="submit" className="user-primary-button" disabled={doctorLeaveSaving}>{doctorLeaveSaving ? "Submitting..." : "Submit Leave Request"}</button>
          </form>
          <section className="doctor-leave-list"><div className="doctor-leave-list-heading"><div><h3>My Leave Requests</h3><p>Only requests submitted by your account are shown.</p></div><span>{doctorLeaves.length} records</span></div>
            <div className="doctor-leave-table-wrap"><table><thead><tr><th>DATE / TIME RANGE</th><th>REASON</th><th>STATUS</th><th>REVIEWED BY</th><th>ACTION</th></tr></thead><tbody>
              {doctorLeaveLoading && doctorLeaves.length === 0 ? <tr><td colSpan="5">Loading your leave requests...</td></tr> : doctorLeaves.length === 0 ? <tr><td colSpan="5"><div className="doctor-leave-empty"><strong>No leave requests yet</strong><p>Your submitted leave requests will appear here.</p></div></td></tr> : doctorLeaves.map(item => <tr key={item.leave_id}><td><strong>{item.from_date}</strong><small>to {item.to_date}</small><small>{item.from_time && item.to_time ? `${item.from_time}–${item.to_time}` : "Full day"}</small></td><td>{item.reason}</td><td><span className={`leave-status-pill ${String(item.status || "").toLowerCase()}`}>{item.status}</span></td><td>{item.approved_by || "Awaiting review"}</td><td>{String(item.status || "").toLowerCase() === "pending" ? <button type="button" className="leave-reject-button" disabled={doctorLeaveLoading} onClick={() => cancelDoctorLeave(item.leave_id)}>Cancel</button> : <span className="doctor-leave-reviewed">—</span>}</td></tr>)}
            </tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "leaves") {
      return (
        <div className="leave-management-page">
          <div className="section-heading leave-page-heading">
            <div><span className="eyebrow">STAFF ADMINISTRATION</span><h2>Leave Management</h2><p className="dashboard-subtitle">Review staff leave requests from the hospital database.</p></div>
            <button type="button" className="user-refresh-button" onClick={() => loadAdminLeaves()} disabled={leaveLoading}>{leaveLoading ? "Loading..." : "↻ Refresh"}</button>
          </div>
          {leaveError && <div className="user-alert user-alert-error">{leaveError}</div>}
          {leaveMessage && <div className="user-alert user-alert-success">{leaveMessage}</div>}
          <div className="leave-stats-grid">
            <article className="leave-stat-card"><span className="leave-stat-icon">▦</span><div><small>Total Requests</small><strong>{leaveTotal}</strong><em>Database records</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon pending">◷</span><div><small>Pending</small><strong>{leaveCounts.pending || 0}</strong><em>Awaiting review</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon approved">✓</span><div><small>Approved</small><strong>{leaveCounts.approved || 0}</strong><em>Approved requests</em></div></article>
            <article className="leave-stat-card"><span className="leave-stat-icon rejected">×</span><div><small>Rejected</small><strong>{leaveCounts.rejected || 0}</strong><em>Rejected requests</em></div></article>
          </div>
          <section className="leave-directory-card">
            <div className="leave-directory-heading"><div><h3>Staff Leave Requests</h3><p>Search and review actual leave records.</p></div><span className="leave-record-count">{adminLeaves.length} records shown</span></div>
            <form className="leave-filter-bar" onSubmit={event => { event.preventDefault(); loadAdminLeaves(); }}>
              <input type="search" value={leaveSearch} onChange={event => setLeaveSearch(event.target.value)} placeholder="Search staff name, role or reason" aria-label="Search leave requests" />
              <select value={leaveStatusFilter} onChange={event => setLeaveStatusFilter(event.target.value)} aria-label="Filter leave status"><option value="all">All statuses</option><option value="Pending">Pending</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option></select>
              <button type="submit" className="user-primary-button" disabled={leaveLoading}>Apply</button>
              <button type="button" className="user-secondary-button" disabled={leaveLoading} onClick={() => { setLeaveSearch(""); setLeaveStatusFilter("all"); loadAdminLeaves("", "all"); }}>Clear</button>
            </form>
            <div className="leave-table-wrap"><table className="leave-table">
              <thead><tr><th>STAFF MEMBER</th><th>ROLE</th><th>LEAVE PERIOD</th><th>REASON</th><th>STATUS</th><th>REVIEWED BY</th><th>ACTIONS</th></tr></thead>
              <tbody>{leaveLoading && adminLeaves.length === 0 ? <tr><td colSpan="7">Loading leave requests...</td></tr> : adminLeaves.length === 0 ? <tr><td colSpan="7"><div className="leave-empty-state"><span>▤</span><strong>No leave requests found</strong><p>No database records match the selected filters.</p></div></td></tr> : adminLeaves.map(item => <tr key={item.leave_id}>
                <td><strong>{item.staff_name}</strong><small>{item.staff_email}</small></td><td>{item.role}</td><td>{item.from_date}<small>to {item.to_date}</small></td><td className="leave-reason-cell">{item.reason}</td><td><span className={`leave-status-pill ${String(item.status || "").toLowerCase()}`}>{item.status}</span></td><td>{item.approved_by || "—"}</td>
                <td><div className="leave-action-buttons">{String(item.status || "").toLowerCase() === "pending" ? <><button type="button" className="leave-approve-button" disabled={leaveLoading} onClick={() => reviewLeave(item.leave_id, "Approved")}>Approve</button><button type="button" className="leave-reject-button" disabled={leaveLoading} onClick={() => reviewLeave(item.leave_id, "Rejected")}>Reject</button></> : <span className="leave-reviewed-label">Reviewed</span>}</div></td>
              </tr>)}</tbody>
            </table></div>
          </section>
        </div>
      );
    }

    if (role === "Admin" && activeSection === "appointments") {
      const countFor = (name) => Number(appointmentCounts[String(name).toLowerCase()] || 0);
      return (
        <div className="appointment-management-page">
          <div className="section-heading appointment-page-heading">
            <div><span className="eyebrow">HOSPITAL OPERATIONS</span><h2>Appointment Management</h2><p className="dashboard-subtitle">Monitor patient bookings from the hospital database.</p></div>
            <button type="button" className="user-refresh-button" onClick={loadAdminAppointments} disabled={appointmentLoading}>{appointmentLoading ? "Loading..." : "↻ Refresh"}</button>
          </div>
          {appointmentError && <div className="user-alert user-alert-error">{appointmentError}</div>}
          <div className="appointment-stats-grid">
            <article className="appointment-stat-card"><span className="appointment-stat-icon">▦</span><div><small>Total Appointments</small><strong>{appointmentTotal}</strong><em>Database records</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon pending">◷</span><div><small>Pending</small><strong>{countFor("pending")}</strong><em>Current status</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon confirmed">✓</span><div><small>Confirmed</small><strong>{countFor("confirmed")}</strong><em>Current status</em></div></article>
            <article className="appointment-stat-card"><span className="appointment-stat-icon cancelled">×</span><div><small>Cancelled</small><strong>{countFor("cancelled")}</strong><em>Current status</em></div></article>
          </div>
          <section className="appointment-directory-card">
            <div className="appointment-directory-heading"><div><h3>Appointment Directory</h3><p>Search and filter real appointment records.</p></div><span className="appointment-record-count">{adminAppointments.length} records shown</span></div>
            <form className="appointment-filter-preview" onSubmit={event => { event.preventDefault(); loadAdminAppointments(); }}>
              <input className="appointment-search-preview" type="search" value={appointmentSearch} onChange={event => setAppointmentSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID" />
              <select className="appointment-filter-chip" value={appointmentStatusFilter} onChange={event => setAppointmentStatusFilter(event.target.value)}><option value="all">All statuses</option>{Object.keys(appointmentCounts).map(status => <option key={status} value={status}>{status.replace(/\b\w/g, c => c.toUpperCase())}</option>)}</select>
              <input className="appointment-filter-chip" type="date" value={appointmentDateFilter} onChange={event => setAppointmentDateFilter(event.target.value)} aria-label="Filter by appointment date" />
              <button type="submit" className="user-primary-button" disabled={appointmentLoading}>Apply</button>
              <button type="button" className="user-secondary-button" onClick={() => { setAppointmentSearch(""); setAppointmentStatusFilter("all"); setAppointmentDateFilter(""); setTimeout(loadAdminAppointments, 0); }}>Clear</button>
            </form>
            <div className="appointment-table-wrap"><table className="appointment-table">
              <thead><tr><th>APPOINTMENT</th><th>PATIENT</th><th>DOCTOR</th><th>OP NUMBER</th><th>DATE & TIME</th><th>STATUS</th></tr></thead>
              <tbody>{appointmentLoading ? <tr><td colSpan="6">Loading appointment records...</td></tr> : adminAppointments.length === 0 ? <tr><td colSpan="6"><div className="appointment-empty-state"><span>▤</span><strong>No appointment records found</strong><p>There are no database records matching these filters.</p></div></td></tr> : adminAppointments.map(item => <tr key={item.appointment_id}><td>APT-{item.appointment_id}</td><td><strong>{item.patient_name}</strong><small>Patient ID: {item.patient_id}</small></td><td>{item.doctor_name}</td><td>{item.op_number || "—"}</td><td>{item.appointment_date || "—"}<small>{item.start_time || ""}{item.end_time ? ` – ${item.end_time}` : ""}</small></td><td><span className={`appointment-status-pill ${String(item.status || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{item.status || "Unknown"}</span></td></tr>)}</tbody>
            </table></div>
          </section>
        </div>
      );
    }



    if (role === "Receptionist" && activeSection === "history") {
      return (
        <div className="reception-history-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient History</h2><p className="dashboard-subtitle">Read-only appointment and clinical history recorded in the hospital database.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatientHistory()} disabled={receptionHistoryLoading}>{receptionHistoryLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {receptionHistoryError && <div className="user-alert user-alert-error" role="alert">{receptionHistoryError}</div>}
          <form className="reception-history-filters" onSubmit={event => { event.preventDefault(); loadReceptionPatientHistory(); }}><input type="search" value={receptionHistorySearch} onChange={event => setReceptionHistorySearch(event.target.value)} placeholder="Search patient, patient ID, OP number or appointment ID"/><input type="number" min="1" value={receptionHistoryDoctor} onChange={event => setReceptionHistoryDoctor(event.target.value)} placeholder="Doctor user ID (optional)"/><label>From <input type="date" value={receptionHistoryFrom} onChange={event => setReceptionHistoryFrom(event.target.value)}/></label><label>To <input type="date" value={receptionHistoryTo} onChange={event => setReceptionHistoryTo(event.target.value)}/></label><button className="user-primary-button" type="submit" disabled={receptionHistoryLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionHistorySearch(""); setReceptionHistoryDoctor(""); setReceptionHistoryFrom(""); setReceptionHistoryTo(""); setReceptionHistorySelected(null); setTimeout(() => loadReceptionPatientHistory(""), 0); }}>Clear</button></form>
          <div className="reception-history-layout"><section className="reception-history-list"><div className="reception-history-list-head"><div><h3>Patient records</h3><p>{receptionHistoryRows.length} appointment record(s)</p></div></div>{receptionHistoryLoading && !receptionHistoryRows.length ? <p className="reception-history-empty">Loading history...</p> : !receptionHistoryRows.length ? <p className="reception-history-empty">No patient history records found.</p> : receptionHistoryRows.map(item => <button type="button" key={item.appointment_id} className={`reception-history-row ${receptionHistorySelected?.appointment_id === item.appointment_id ? "selected" : ""}`} onClick={() => setReceptionHistorySelected(item)}><span className="reception-history-avatar">{(item.patient_name || "P").slice(0,1).toUpperCase()}</span><span><strong>{item.patient_name}</strong><small>{item.op_number} · Patient #{item.patient_id}</small><small>{item.appointment_date} · {item.doctor_name}</small></span><b>›</b></button>)}</section>
          <section className="reception-history-detail">{!receptionHistorySelected ? <div className="reception-history-empty"><strong>Select a patient record</strong><p>Choose an appointment to view its recorded details.</p></div> : <><div className="reception-history-detail-head"><div><span className="eyebrow">PATIENT RECORD</span><h3>{receptionHistorySelected.patient_name}</h3><p>{receptionHistorySelected.op_number} · Appointment #{receptionHistorySelected.appointment_id}</p></div><span className="appointment-status-pill">{receptionHistorySelected.status}</span></div><div className="reception-history-facts">{[["Patient ID",receptionHistorySelected.patient_id],["Phone",receptionHistorySelected.patient_phone],["Email",receptionHistorySelected.patient_email],["Date of birth",receptionHistorySelected.date_of_birth],["Gender",receptionHistorySelected.gender],["Blood group",receptionHistorySelected.blood_group],["Doctor",receptionHistorySelected.doctor_name],["Appointment",`${receptionHistorySelected.appointment_date || ""} ${receptionHistorySelected.start_time || ""}`],["Address",receptionHistorySelected.address]].map(([label,value]) => <div key={label}><small>{label}</small><strong>{value || "Not recorded"}</strong></div>)}</div><div className="reception-history-clinical"><h4>Consultation</h4>{!receptionHistorySelected.has_consultation ? <p>No consultation has been recorded for this appointment.</p> : <>{[["Symptoms",receptionHistorySelected.symptoms],["Diagnosis",receptionHistorySelected.diagnosis],["Treatment plan",receptionHistorySelected.treatment_plan],["Consultation notes",receptionHistorySelected.consultation_notes],["Follow-up date",receptionHistorySelected.followup_date]].map(([label,value]) => <div key={label}><small>{label}</small><p>{value || "Not recorded"}</p></div>)}</>}</div><div className="reception-history-clinical"><h4>Prescriptions</h4>{!receptionHistorySelected.prescriptions?.length ? <p>No prescriptions recorded.</p> : receptionHistorySelected.prescriptions.map(rx => <article className="reception-history-prescription" key={rx.prescription_id}><strong>Prescription #{rx.prescription_id}</strong><small>{rx.prescribed_at ? new Date(rx.prescribed_at).toLocaleString() : "Date not recorded"}</small>{rx.instructions && <p>{rx.instructions}</p>}{rx.items?.map((item,index) => <p key={index}><b>{item.medicine_name}</b> · {item.dosage || "Dosage not recorded"} · {item.frequency || "Frequency not recorded"} · {item.duration || "Duration not recorded"}{item.instructions ? ` · ${item.instructions}` : ""}</p>)}</article>)}</div></>}</section></div>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "checkin") {
      const checkedCount = checkinRows.filter(row => row.checked_in).length;
      return (
        <div className="reception-checkin-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient Check-in</h2><p className="dashboard-subtitle">Check in patients with appointments scheduled for the selected date.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionCheckins()} disabled={checkinLoading}>{checkinLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {checkinError && <div className="user-alert user-alert-error" role="alert">{checkinError}</div>}
          {checkinMessage && <div className="user-alert user-alert-success" role="status">{checkinMessage}</div>}
          <div className="reception-checkin-stats"><article><small>Appointments</small><strong>{checkinRows.length}</strong></article><article><small>Checked in</small><strong>{checkedCount}</strong></article><article><small>Waiting</small><strong>{checkinRows.length - checkedCount}</strong></article></div>
          <form className="reception-checkin-filters" onSubmit={event => { event.preventDefault(); loadReceptionCheckins(); }}><input type="search" value={checkinSearch} onChange={event => setCheckinSearch(event.target.value)} placeholder="Search patient, OP number or appointment ID"/><input type="date" value={checkinDate} onChange={event => setCheckinDate(event.target.value)}/><button className="user-primary-button" type="submit" disabled={checkinLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { const today = new Date().toISOString().slice(0,10); setCheckinSearch(""); setCheckinDate(today); loadReceptionCheckins("", today); }}>Today</button></form>
          <section className="reception-checkin-table-card"><div className="reception-checkin-table-head"><div><h3>Appointment queue</h3><p>Live appointments and check-in timestamps from the database.</p></div></div><div className="reception-checkin-table-wrap"><table><thead><tr><th>OP NUMBER</th><th>PATIENT</th><th>DOCTOR</th><th>APPOINTMENT TIME</th><th>CHECK-IN STATUS</th><th>ACTION</th></tr></thead><tbody>{checkinLoading ? <tr><td colSpan="6">Loading today's appointments...</td></tr> : checkinRows.length === 0 ? <tr><td colSpan="6"><div className="reception-checkin-empty"><strong>No appointments found</strong><p>No eligible appointment records were found for this date.</p></div></td></tr> : checkinRows.map(row => <tr key={row.appointment_id}><td><strong>{row.op_number}</strong><small>APT-{row.appointment_id}</small></td><td><strong>{row.patient_name}</strong><small>Patient #{row.patient_id} · {row.patient_phone || "No phone"}</small></td><td>{row.doctor_name}</td><td>{row.start_time} – {row.end_time}<small>{row.appointment_date}</small></td><td><span className={`reception-checkin-status ${row.checked_in ? "checked" : "waiting"}`}>{row.checked_in ? "Checked in" : "Waiting"}</span>{row.checkin_time && <small className="reception-checkin-time">{new Date(row.checkin_time).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small>}</td><td>{row.checked_in ? <span className="reception-action-muted">Already checked in</span> : <button type="button" className="reception-checkin-action" onClick={() => submitReceptionCheckin(row.appointment_id)} disabled={checkinSavingId === row.appointment_id}>{checkinSavingId === row.appointment_id ? "Saving..." : "Mark arrived"}</button>}</td></tr>)}</tbody></table></div></section>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "appointments") {
      return (
        <div className="reception-appointments-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Appointments Management</h2><p className="dashboard-subtitle">Manage appointments created by your receptionist account.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionAppointments()} disabled={receptionAppointmentLoading}>{receptionAppointmentLoading ? "Loading..." : "↻ Refresh"}</button></div>
          {receptionAppointmentError && <div className="user-alert user-alert-error" role="alert">{receptionAppointmentError}</div>}
          {receptionAppointmentMessage && <div className="user-alert user-alert-success" role="status">{receptionAppointmentMessage}</div>}
          <form className="reception-appointment-filters" onSubmit={e => { e.preventDefault(); loadReceptionAppointments(); }}><input type="search" value={receptionAppointmentSearch} onChange={e => setReceptionAppointmentSearch(e.target.value)} placeholder="Search patient, OP number or appointment ID"/><select value={receptionAppointmentStatus} onChange={e => setReceptionAppointmentStatus(e.target.value)}><option value="">All statuses</option><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select><input type="date" value={receptionAppointmentDate} onChange={e => setReceptionAppointmentDate(e.target.value)}/><button className="user-primary-button" type="submit" disabled={receptionAppointmentLoading}>Apply filters</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionAppointmentSearch(""); setReceptionAppointmentStatus(""); setReceptionAppointmentDate(""); loadReceptionAppointments("","",""); }}>Clear</button></form>
          <section className="reception-appointment-table-card"><div className="reception-appointment-table-head"><div><h3>Appointment records</h3><p>{receptionAppointments.length} database record(s)</p></div></div><div className="reception-appointment-table-wrap"><table><thead><tr><th>OP / APPOINTMENT</th><th>PATIENT</th><th>DOCTOR</th><th>DATE & TIME</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{receptionAppointmentLoading ? <tr><td colSpan="6">Loading appointment records...</td></tr> : receptionAppointments.length === 0 ? <tr><td colSpan="6"><div className="reception-appointment-empty"><strong>No appointments found</strong><p>No database records match your filters.</p></div></td></tr> : receptionAppointments.map(item => <tr key={item.appointment_id}><td><strong>{item.op_number || "—"}</strong><small>APT-{item.appointment_id}</small></td><td><strong>{item.patient_name}</strong><small>Patient #{item.patient_id} · {item.patient_phone || "No phone"}</small></td><td>{item.doctor_name}</td><td>{item.appointment_date}<small>{item.start_time} – {item.end_time}</small></td><td><span className={`appointment-status-pill ${String(item.status).toLowerCase().replace(/[^a-z0-9]+/g,"-")}`}>{item.status}</span></td><td>{!["cancelled","canceled","completed"].includes(String(item.status).toLowerCase()) ? <button type="button" className="reception-cancel-button" onClick={() => { setCancelAppointment(item); setCancelReason(""); }}>Cancel</button> : <span className="reception-action-muted">No action</span>}</td></tr>)}</tbody></table></div></section>
          {cancelAppointment && <div className="reception-cancel-backdrop"><form className="reception-cancel-dialog" onSubmit={submitReceptionCancellation}><div><span className="eyebrow">CANCEL APPOINTMENT</span><h3>Cancel {cancelAppointment.op_number}</h3><p>{cancelAppointment.patient_name} · {cancelAppointment.appointment_date} at {cancelAppointment.start_time}</p></div><label>Reason for cancellation<textarea required minLength={3} maxLength={500} rows={4} value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="Enter the reason for cancellation"/></label><p className="reception-cancel-policy">Cancellation is allowed only at least 1 hour before the appointment. The released time slot becomes available for rebooking.</p><div className="reception-cancel-actions"><button type="button" className="user-secondary-button" onClick={() => setCancelAppointment(null)} disabled={cancelSaving}>Keep appointment</button><button type="submit" className="reception-cancel-confirm" disabled={cancelSaving || cancelReason.trim().length < 3}>{cancelSaving ? "Cancelling..." : "Confirm cancellation"}</button></div></form></div>}
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "booking") {
      return (
        <div className="reception-booking-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Book Appointment</h2><p className="dashboard-subtitle">Choose an existing patient, doctor and available time slot.</p></div></div>
          {bookingError && <div className="user-alert user-alert-error" role="alert">{bookingError}</div>}
          {bookingMessage && <div className="user-alert user-alert-success" role="status">{bookingMessage}</div>}
          {bookingConfirmation && <section className="reception-booking-confirmation"><span>BOOKING CONFIRMED</span><h3>{bookingConfirmation.op_number}</h3><p>{bookingConfirmation.patient_name} · Dr. {bookingConfirmation.doctor_name}</p><p>{bookingConfirmation.appointment_date} · {bookingConfirmation.start_time} – {bookingConfirmation.end_time}</p><strong>Status: {bookingConfirmation.status}</strong></section>}
          <form className="reception-booking-card" onSubmit={submitReceptionBooking}>
            <div className="reception-booking-step"><span>01</span><div><h3>Select patient</h3><p>Search the existing patient database.</p></div></div>
            <div className="reception-booking-patient-search"><input type="search" value={bookingPatientSearch} onChange={e => setBookingPatientSearch(e.target.value)} placeholder="Search patient by name, phone, email or ID"/><button type="button" className="user-secondary-button" onClick={() => loadBookingPatients()} disabled={bookingLoading}>Search</button></div>
            <label className="reception-booking-field">Patient *<select required value={bookingForm.patient_id} onChange={e => setBookingForm(v => ({ ...v, patient_id: e.target.value }))}><option value="">Select patient</option>{bookingPatients.map(p => <option key={p.patient_id} value={p.patient_id}>{p.name} · Patient #{p.patient_id} · {p.phone || p.email}</option>)}</select></label>
            <div className="reception-booking-step"><span>02</span><div><h3>Select department and doctor</h3><p>Only active doctors are listed.</p></div></div>
            <div className="reception-booking-grid"><label className="reception-booking-field">Department<select value={bookingForm.department_id} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,department_id:value,doctor_id:"",slot_id:""})); loadBookingDoctors(value); }}><option value="">All departments</option>{bookingDepartments.map(d => <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}</select></label><label className="reception-booking-field">Doctor *<select required value={bookingForm.doctor_id} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,doctor_id:value,slot_id:""})); setBookingSlots([]); }}><option value="">Select doctor</option>{bookingDoctors.map(d => <option key={d.doctor_id} value={d.doctor_id}>{d.doctor_name} · {d.department_name}</option>)}</select></label></div>
            <div className="reception-booking-step"><span>03</span><div><h3>Choose date and time</h3><p>Only available slots configured for the selected doctor are shown.</p></div></div>
            <div className="reception-booking-grid"><label className="reception-booking-field">Appointment date *<input type="date" required min={new Date().toISOString().slice(0,10)} value={bookingForm.slot_date} onChange={e => { const value=e.target.value; setBookingForm(v => ({...v,slot_date:value,slot_id:""})); setBookingSlots([]); }} /></label><div className="reception-booking-field"><span>Available time slots *</span><button type="button" className="user-secondary-button reception-slot-refresh" disabled={!bookingForm.doctor_id || !bookingForm.slot_date || bookingLoading} onClick={() => loadBookingSlots()}>{bookingLoading ? "Loading..." : "Show available slots"}</button></div></div>
            <div className="reception-booking-slots">{bookingSlots.length === 0 ? <p>{bookingForm.doctor_id && bookingForm.slot_date ? "No available slots loaded. Click Show available slots or check the doctor's schedule." : "Select a doctor and date to view available time slots."}</p> : bookingSlots.map(slot => <label key={slot.slot_id} className={`reception-slot-option ${String(bookingForm.slot_id)===String(slot.slot_id)?"selected":""}`}><input type="radio" name="booking-slot" value={slot.slot_id} checked={String(bookingForm.slot_id)===String(slot.slot_id)} onChange={e => setBookingForm(v => ({...v,slot_id:e.target.value}))}/><span>{slot.start_time} – {slot.end_time}</span></label>)}</div>
            <div className="reception-booking-actions"><button type="submit" className="user-primary-button" disabled={bookingSaving}>{bookingSaving ? "Booking..." : "Confirm Appointment"}</button><button type="button" className="user-secondary-button" disabled={bookingSaving} onClick={() => { setBookingForm({patient_id:"",department_id:"",doctor_id:"",slot_date:"",slot_id:""}); setBookingSlots([]); setBookingConfirmation(null); setBookingMessage(""); setBookingError(""); }}>Reset</button></div>
          </form>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "register") {
      return (
        <div className="reception-patient-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Register Patient</h2><p className="dashboard-subtitle">Create a patient account and save the patient's details to the hospital database.</p></div></div>
          {receptionPatientMessage && <div className="user-alert user-alert-success" role="status">{receptionPatientMessage}</div>}
          {receptionPatientError && <div className="user-alert user-alert-error" role="alert">{receptionPatientError}</div>}
          <form className="reception-patient-form" onSubmit={submitReceptionPatient} autoComplete="off">
            <div className="reception-patient-form-heading"><h3>Patient information</h3><p>Fields marked * are required. Email and phone must be unique.</p></div>
            <div className="reception-patient-fields">
              <label>Full name *<input required minLength="2" maxLength="120" value={receptionPatientForm.name} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, name: e.target.value })} placeholder="Enter patient name" /></label>
              <label>Email address *<input type="email" required value={receptionPatientForm.email} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, email: e.target.value })} placeholder="patient@example.com" /></label>
              <label>Temporary login password *<input type="password" required minLength="8" maxLength="128" autoComplete="new-password" value={receptionPatientForm.password} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, password: e.target.value })} placeholder="At least 8 characters" /></label>
              <label>Phone number *<input type="tel" required inputMode="numeric" maxLength="10" value={receptionPatientForm.phone} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, phone: normalizePhone(e.target.value) })} placeholder="10-digit mobile number" /></label>
              <label>Date of birth<input type="date" value={receptionPatientForm.date_of_birth} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, date_of_birth: e.target.value })} /></label>
              <label>Gender<select value={receptionPatientForm.gender} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, gender: e.target.value })}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option></select></label>
              <label>Blood group<select value={receptionPatientForm.blood_group} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, blood_group: e.target.value })}><option value="">Select blood group</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(group => <option key={group}>{group}</option>)}</select></label>
              <label className="reception-patient-address">Address<textarea rows="3" value={receptionPatientForm.address} onChange={e => setReceptionPatientForm({ ...receptionPatientForm, address: e.target.value })} placeholder="Enter patient address" /></label>
            </div>
            <div className="reception-patient-form-actions"><button type="submit" className="user-primary-button" disabled={receptionPatientSaving}>{receptionPatientSaving ? "Registering..." : "Register Patient"}</button><button type="button" className="user-secondary-button" disabled={receptionPatientSaving} onClick={() => { setReceptionPatientForm({ name: "", email: "", password: "", phone: "", date_of_birth: "", gender: "", blood_group: "", address: "" }); setReceptionPatientError(""); setReceptionPatientMessage(""); }}>Clear Form</button></div>
          </form>
          <section className="reception-patient-list"><div className="section-heading"><div><h3>Recently registered patients</h3><p className="dashboard-subtitle">Live records returned by the database. OP numbers are assigned when appointments are booked.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatients("")} disabled={receptionPatientLoading}>↻ Refresh</button></div>
            <div className="reception-patient-table-wrap"><table><thead><tr><th>PATIENT ID</th><th>NAME</th><th>PHONE</th><th>EMAIL</th><th>DATE OF BIRTH</th></tr></thead><tbody>{receptionPatientLoading ? <tr><td colSpan="5">Loading patient records...</td></tr> : receptionPatients.length === 0 ? <tr><td colSpan="5"><div className="reception-patient-empty"><strong>No patient records found</strong><p>No records are currently returned by the database.</p></div></td></tr> : receptionPatients.slice(0,8).map(patient => <tr key={patient.patient_id}><td>#{patient.patient_id}</td><td><strong>{patient.name}</strong></td><td>{patient.phone || "—"}</td><td>{patient.email}</td><td>{patient.date_of_birth || "—"}</td></tr>)}</tbody></table></div>
          </section>
        </div>
      );
    }

    if (role === "Receptionist" && activeSection === "patients") {
      return (
        <div className="reception-patient-page">
          <div className="section-heading"><div><span className="eyebrow">RECEPTION WORKSPACE</span><h2>Patient Management</h2><p className="dashboard-subtitle">Find patient records, review details and update contact information.</p></div><button type="button" className="user-refresh-button" onClick={() => loadReceptionPatients()} disabled={receptionPatientLoading}>↻ Refresh</button></div>
          {receptionPatientError && <div className="user-alert user-alert-error" role="alert">{receptionPatientError}</div>}
          {receptionPatientMessage && <div className="user-alert user-alert-success" role="status">{receptionPatientMessage}</div>}
          <form className="reception-patient-search" onSubmit={e => { e.preventDefault(); loadReceptionPatients(); }}><input type="search" value={receptionPatientSearch} onChange={e => setReceptionPatientSearch(e.target.value)} placeholder="Search by patient name, ID, phone or email"/><button className="user-primary-button" type="submit" disabled={receptionPatientLoading}>Search</button><button className="user-secondary-button" type="button" onClick={() => { setReceptionPatientSearch(""); loadReceptionPatients(""); }}>Clear</button></form>
          <section className="reception-patient-list"><div className="reception-patient-table-wrap"><table><thead><tr><th>PATIENT ID</th><th>NAME</th><th>PHONE</th><th>EMAIL</th><th>GENDER</th><th>BLOOD GROUP</th><th>ACTIONS</th></tr></thead><tbody>{receptionPatientLoading ? <tr><td colSpan="7">Loading patient records...</td></tr> : receptionPatients.length === 0 ? <tr><td colSpan="7"><div className="reception-patient-empty"><strong>No patient records found</strong><p>Try another search term or register a new patient.</p></div></td></tr> : receptionPatients.map(patient => <tr key={patient.patient_id}><td>#{patient.patient_id}</td><td><strong>{patient.name}</strong></td><td>{patient.phone || "—"}</td><td>{patient.email}</td><td>{patient.gender || "—"}</td><td>{patient.blood_group || "—"}</td><td><div className="reception-patient-actions"><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientDetail(patient)}>View</button><button type="button" className="user-primary-button" onClick={() => startReceptionPatientEdit(patient)}>Edit</button></div></td></tr>)}</tbody></table></div></section>
          {receptionPatientDetail && <div className="reception-patient-modal-backdrop" role="presentation" onClick={() => setReceptionPatientDetail(null)}><section className="reception-patient-modal" role="dialog" aria-modal="true" aria-labelledby="reception-patient-detail-title" onClick={e => e.stopPropagation()}><div className="reception-patient-modal-head"><div><span className="eyebrow">PATIENT RECORD</span><h3 id="reception-patient-detail-title">{receptionPatientDetail.name}</h3></div><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientDetail(null)}>Close</button></div><dl className="reception-patient-detail-grid">{[["Patient ID", `#${receptionPatientDetail.patient_id}`],["Email",receptionPatientDetail.email],["Phone",receptionPatientDetail.phone],["Date of birth",receptionPatientDetail.date_of_birth],["Gender",receptionPatientDetail.gender],["Blood group",receptionPatientDetail.blood_group],["Address",receptionPatientDetail.address]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><p className="reception-patient-note">Appointment history is available through the appointment records page.</p></section></div>}
          {receptionPatientEditing && <div className="reception-patient-modal-backdrop" role="presentation"><form className="reception-patient-modal" onSubmit={saveReceptionPatientEdit}><div className="reception-patient-modal-head"><div><span className="eyebrow">UPDATE RECORD</span><h3>Edit patient details</h3></div><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientEditing(null)}>Close</button></div><div className="reception-patient-edit-grid"><label>Full name *<input required minLength="2" value={receptionPatientEditForm.name} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,name:e.target.value})}/></label><label>Phone number *<input required maxLength="10" value={receptionPatientEditForm.phone} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,phone:normalizePhone(e.target.value)})}/></label><label>Date of birth<input type="date" value={receptionPatientEditForm.date_of_birth} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,date_of_birth:e.target.value})}/></label><label>Gender<select value={receptionPatientEditForm.gender} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,gender:e.target.value})}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option></select></label><label>Blood group<select value={receptionPatientEditForm.blood_group} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,blood_group:e.target.value})}><option value="">Select blood group</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(group => <option key={group}>{group}</option>)}</select></label><label className="reception-patient-edit-address">Address<textarea rows="3" value={receptionPatientEditForm.address} onChange={e => setReceptionPatientEditForm({...receptionPatientEditForm,address:e.target.value})}/></label></div><div className="reception-patient-modal-actions"><button type="button" className="user-secondary-button" onClick={() => setReceptionPatientEditing(null)} disabled={receptionPatientSaving}>Cancel</button><button type="submit" className="user-primary-button" disabled={receptionPatientSaving}>{receptionPatientSaving ? "Saving..." : "Save changes"}</button></div></form></div>}
        </div>
      );
    }

    return (
      <div className="dashboard-panel">
        <span className="eyebrow">{role?.toUpperCase()} PORTAL</span>
        <h2>{currentItem?.title || "Section"}</h2>
        <p>{sectionDescriptions[activeSection] || "This section will be connected to the backend."}</p>
        <p className="dashboard-subtitle">
          This page is a frontend placeholder. It does not create or display fake medical or appointment records.
        </p>
        <button className="back-button" type="button" onClick={() => setActiveSection("overview")}>
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  function renderDashboard() {
    const role = currentUser?.role || "User";
    const roleIcon = roles.find(item => item.name === role)?.icon || "👤";

    return (
      <section className="patient-dashboard">
        <div className="dashboard-welcome">
          <div>
            <span className="eyebrow">{role.toUpperCase()} PORTAL</span>
            <h1>Welcome, {currentUser?.name || role}!</h1>
            <p>Manage your {role.toLowerCase()} portal services.</p>
          </div>
          <div className="dashboard-avatar">{roleIcon}</div>
        </div>

        <div className="dashboard-layout">
          <aside className="dashboard-sidebar">
            <h3>{role} Menu</h3>
            {menuItems.map(item => (
              <button key={item.key}
                className={activeSection === item.key ? "active" : ""}
                onClick={() => setActiveSection(item.key)}>
                {item.icon} {item.title}
              </button>
            ))}
            <button type="button" className="logout-button" onClick={handleLogout}>
              ↪ Logout
            </button>
          </aside>

          <div className="dashboard-content">
            {renderDashboardContent()}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="app">
      <nav className="navbar">
        <div className="brand">
          <span className="brand-icon">✚</span>
          <span>Care<span className="brand-light">Point</span></span>
        </div>
        <span className="nav-label">HOSPITAL MANAGEMENT SYSTEM</span>
        {dashboard && (
          <button type="button" className="nav-logout" onClick={handleLogout}>
            Logout
          </button>
        )}
      </nav>

      <main className="main">
        {dashboard ? renderDashboard() : !selectedRole ? (
          <>
            <section className="hero">
              <div className="hero-content">
                <span className="eyebrow">WELCOME TO CAREPOINT</span>
                <h1>Healthcare management,<br />made simpler.</h1>
                <p>
                  One connected platform for hospital administration,
                  doctors, receptionists and patients.
                </p>
              </div>
              <div className="hero-symbol">✚</div>
            </section>

            <section className="role-section">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">GET STARTED</span>
                  <h2>Select your portal</h2>
                  <p>Choose your role to continue.</p>
                </div>
              </div>
              <div className="role-grid">
                {roles.map(role => (
                  <article className="role-card" key={role.name}>
                    <div className="role-icon">{role.icon}</div>
                    <h3>{role.name}</h3>
                    <p>{role.desc}</p>
                    <button type="button" className="role-button"
                      onClick={() => openLogin(role.name)}>
                      Continue as {role.name} <span>→</span>
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="login-section">
            <button type="button" className="back-button" onClick={goBack}>
              <span>←</span> Back to portals
            </button>

            <div className="login-card">
              <div className="login-icon">{selectedRoleData?.icon}</div>
              <span className="eyebrow">CAREPOINT PORTAL</span>
              <h2>
                {selectedRole === "Patient" && isRegister
                  ? "Create Patient Account"
                  : `${selectedRole} Sign In`}
              </h2>
              <p>
                {selectedRole === "Patient" && isRegister
                  ? "Enter your details to create your account."
                  : "Enter your account details to continue."}
              </p>

              <form onSubmit={isRegister ? handleRegister : handleLogin}>
                {selectedRole === "Patient" && isRegister && (
                  <>
                    <label htmlFor="name">Full name</label>
                    <input id="name" type="text" placeholder="Enter your full name"
                      value={name} onChange={event => setName(event.target.value)}
                      minLength={2} maxLength={120} required />

                    <label htmlFor="phone">Phone number</label>
                    <input id="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}"
                      placeholder="Enter 10-digit phone number" value={phone}
                      onChange={event => setPhone(normalizePhone(event.target.value))}
                      maxLength={10} minLength={10} required />
                  </>
                )}

                <label htmlFor="email">Email address</label>
                <input id="email" type="email" placeholder="Enter your email"
                  value={email} onChange={event => { setEmail(event.target.value); setMessage(""); }}
                  autoComplete="off" required />

                <label htmlFor="password">Password</label>
                <input id="password" type="password" placeholder="Enter your password"
                  value={password} onChange={event => { setPassword(event.target.value); setMessage(""); }}
                  minLength={isRegister ? 8 : undefined} maxLength={128} required />

                <button className="login-button" type="submit" disabled={loading}>
                  {loading ? "Please wait..." : isRegister ? "Create Account" : "Sign In"}
                  <span>→</span>
                </button>
              </form>

              {selectedRole === "Patient" && (
                <div className="account-switch">
                  {isRegister ? (
                    <p>Already have an account?{" "}
                      <button type="button" onClick={() => { setIsRegister(false); clearForm(); }}>
                        Sign In
                      </button>
                    </p>
                  ) : (
                    <p>New patient?{" "}
                      <button type="button" onClick={() => { setIsRegister(true); clearForm(); }}>
                        Create New Account
                      </button>
                    </p>
                  )}
                </div>
              )}

              {message && <p className="message" role="status">{message}</p>}
              <p className="security-note">Secure hospital portal access</p>
            </div>
          </section>
        )}
      </main>

      <footer>© 2026 CarePoint Hospital Management System</footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
