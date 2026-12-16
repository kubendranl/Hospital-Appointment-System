
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    func
)

from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


# =====================================================
# ROLES
# =====================================================

class Role(Base):
    __tablename__ = "roles"

    role_id: Mapped[int] = mapped_column(primary_key=True)
    role_name: Mapped[str] = mapped_column(
        String(40),
        unique=True,
        nullable=False
    )


# =====================================================
# DEPARTMENTS
# =====================================================

class Department(Base):
    __tablename__ = "departments"

    department_id: Mapped[int] = mapped_column(primary_key=True)

    department_name: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False
    )

    description: Mapped[str | None] = mapped_column(Text)


# =====================================================
# USERS
# =====================================================

class User(Base):
    __tablename__ = "users"

    user_id: Mapped[int] = mapped_column(primary_key=True)

    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.role_id"),
        nullable=False
    )

    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.department_id")
    )

    name: Mapped[str] = mapped_column(
        String(120),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    phone: Mapped[str | None] = mapped_column(String(30))

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True
    )


# =====================================================
# PATIENTS
# =====================================================

class Patient(Base):
    __tablename__ = "patients"

    patient_id: Mapped[int] = mapped_column(primary_key=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        unique=True
    )

    date_of_birth: Mapped[Date | None] = mapped_column(Date)

    gender: Mapped[str | None] = mapped_column(String(30))

    blood_group: Mapped[str | None] = mapped_column(String(5))

    address: Mapped[str | None] = mapped_column(Text)


# =====================================================
# RECEPTIONISTS
# =====================================================

class Receptionist(Base):
    __tablename__ = "receptionists"

    receptionist_id: Mapped[int] = mapped_column(primary_key=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        unique=True
    )

    employee_code: Mapped[str] = mapped_column(
        String(50),
        unique=True
    )

    joining_date: Mapped[Date | None] = mapped_column(Date)


# =====================================================
# USER LEAVES
# =====================================================

class UserLeave(Base):
    __tablename__ = "user_leaves"

    leave_id: Mapped[int] = mapped_column(primary_key=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False
    )

    approved_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.user_id")
    )

    from_date: Mapped[Date] = mapped_column(
        Date,
        nullable=False
    )

    to_date: Mapped[Date] = mapped_column(
        Date,
        nullable=False
    )

    # NULL times mean full-day leave for the selected date range.
    from_time: Mapped[Time | None] = mapped_column(Time, nullable=True)
    to_time: Mapped[Time | None] = mapped_column(Time, nullable=True)

    reason: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="Pending"
    )


# =====================================================
# DOCTOR SCHEDULES
# =====================================================

class DoctorSchedule(Base):
    __tablename__ = "doctor_schedules"

    schedule_id: Mapped[int] = mapped_column(primary_key=True)

    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False
    )

    working_day: Mapped[str] = mapped_column(
        String(15),
        nullable=False
    )

    start_time: Mapped[Time] = mapped_column(
        Time,
        nullable=False
    )

    end_time: Mapped[Time] = mapped_column(
        Time,
        nullable=False
    )

    slot_duration: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )


# =====================================================
# TIME SLOTS
# =====================================================

class TimeSlot(Base):
    __tablename__ = "time_slots"

    slot_id: Mapped[int] = mapped_column(primary_key=True)

    schedule_id: Mapped[int] = mapped_column(
        ForeignKey("doctor_schedules.schedule_id"),
        nullable=False
    )

    slot_date: Mapped[Date] = mapped_column(
        Date,
        nullable=False
    )

    start_time: Mapped[Time] = mapped_column(
        Time,
        nullable=False
    )

    end_time: Mapped[Time] = mapped_column(
        Time,
        nullable=False
    )

    is_available: Mapped[bool] = mapped_column(
        Boolean,
        default=True
    )

    __table_args__ = (
        UniqueConstraint(
            "schedule_id",
            "slot_date",
            "start_time"
        ),
    )


# =====================================================
# APPOINTMENT STATUSES
# =====================================================

class AppointmentStatus(Base):
    __tablename__ = "appointment_statuses"

    status_id: Mapped[int] = mapped_column(primary_key=True)

    status_name: Mapped[str] = mapped_column(
        String(30),
        unique=True,
        nullable=False
    )


# =====================================================
# APPOINTMENTS
# =====================================================

class Appointment(Base):
    __tablename__ = "appointments"

    appointment_id: Mapped[int] = mapped_column(primary_key=True)

    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.patient_id"),
        nullable=False
    )

    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False
    )

    slot_id: Mapped[int] = mapped_column(
        ForeignKey("time_slots.slot_id"),
        nullable=False
    )

    status_id: Mapped[int] = mapped_column(
        ForeignKey("appointment_statuses.status_id"),
        nullable=False
    )

    booked_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False
    )

    op_number: Mapped[str] = mapped_column(
        String(30),
        unique=True,
        nullable=False
    )

    booked_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# =====================================================
# CHECK-INS
# =====================================================

class CheckIn(Base):
    __tablename__ = "check_ins"

    checkin_id: Mapped[int] = mapped_column(primary_key=True)

    appointment_id: Mapped[int] = mapped_column(
        ForeignKey("appointments.appointment_id"),
        unique=True
    )

    receptionist_id: Mapped[int] = mapped_column(
        ForeignKey("receptionists.receptionist_id")
    )

    checkin_time: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# =====================================================
# CONSULTATIONS
# =====================================================

class Consultation(Base):
    __tablename__ = "consultations"

    consultation_id: Mapped[int] = mapped_column(primary_key=True)

    appointment_id: Mapped[int] = mapped_column(
        ForeignKey("appointments.appointment_id"),
        unique=True
    )

    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False
    )

    symptoms: Mapped[str | None] = mapped_column(Text)

    diagnosis: Mapped[str | None] = mapped_column(Text)

    treatment_plan: Mapped[str | None] = mapped_column(Text)

    consultation_notes: Mapped[str | None] = mapped_column(Text)

    followup_date: Mapped[Date | None] = mapped_column(Date)


# =====================================================
# PRESCRIPTIONS
# =====================================================

class Prescription(Base):
    __tablename__ = "prescriptions"

    prescription_id: Mapped[int] = mapped_column(primary_key=True)

    consultation_id: Mapped[int] = mapped_column(
        ForeignKey("consultations.consultation_id")
    )

    prescribed_by: Mapped[int] = mapped_column(
        ForeignKey("users.user_id")
    )

    prescribed_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    instructions: Mapped[str | None] = mapped_column(Text)


# =====================================================
# PRESCRIPTION ITEMS
# =====================================================

class PrescriptionItem(Base):
    __tablename__ = "prescription_items"

    item_id: Mapped[int] = mapped_column(primary_key=True)

    prescription_id: Mapped[int] = mapped_column(
        ForeignKey("prescriptions.prescription_id")
    )

    medicine_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    dosage: Mapped[str | None] = mapped_column(String(100))

    frequency: Mapped[str | None] = mapped_column(String(100))

    duration: Mapped[str | None] = mapped_column(String(100))

    instructions: Mapped[str | None] = mapped_column(Text)


# =====================================================
# CANCELLATIONS
# =====================================================

class Cancellation(Base):
    __tablename__ = "cancellations"

    cancellation_id: Mapped[int] = mapped_column(primary_key=True)

    appointment_id: Mapped[int] = mapped_column(
        ForeignKey("appointments.appointment_id")
    )

    cancelled_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id")
    )

    cancellation_reason: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    cancelled_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# =====================================================
# AUDIT LOGS
# =====================================================

class AuditLog(Base):
    __tablename__ = "audit_logs"

    log_id: Mapped[int] = mapped_column(primary_key=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id")
    )

    action: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    details: Mapped[str | None] = mapped_column(Text)

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )
# =====================================================
# AUTHENTICATION SESSIONS
# =====================================================

class AuthSession(Base):
    __tablename__ = "auth_sessions"

    session_id: Mapped[int] = mapped_column(primary_key=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.user_id"),
        nullable=False,
        index=True
    )

    refresh_token_hash: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False
    )

    expires_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    revoked_at: Mapped[DateTime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    user_agent: Mapped[str | None] = mapped_column(String(500))

    ip_address: Mapped[str | None] = mapped_column(String(50))
