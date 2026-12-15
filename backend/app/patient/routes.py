
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    User,
    Role,
    Patient,
    Department,
    DoctorSchedule,
    TimeSlot,
    UserLeave,
    Appointment,
    AppointmentStatus,
    Cancellation,
    Consultation,
    Prescription,
    PrescriptionItem,
)
from ..auth.dependencies import require_role


router = APIRouter(prefix="/patient", tags=["Patient"])


# =====================================================
# HELPERS
# =====================================================

def get_patient(db: Session, user: User):
    patient = db.query(Patient).filter(
        Patient.user_id == user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    return patient


def get_doctor_role(db: Session):
    role = db.query(Role).filter(
        func.lower(Role.role_name) == "doctor"
    ).first()

    if not role:
        raise HTTPException(
            status_code=500,
            detail="Doctor role is not configured."
        )

    return role


def is_doctor_on_leave(db: Session, doctor_id: int, slot: TimeSlot):
    leaves = db.query(UserLeave).filter(
        UserLeave.user_id == doctor_id,
        func.lower(UserLeave.status).in_(["pending", "approved"]),
        UserLeave.from_date <= slot.slot_date,
        UserLeave.to_date >= slot.slot_date
    ).all()

    for leave in leaves:
        from_time = getattr(leave, "from_time", None)
        to_time = getattr(leave, "to_time", None)

        if from_time is None or to_time is None:
            return True

        if slot.end_time > from_time and slot.start_time < to_time:
            return True

    return False


# =====================================================
# REQUEST SCHEMAS
# =====================================================

class PatientBookingCreate(BaseModel):
    slot_id: int = Field(gt=0)


class PatientCancellation(BaseModel):
    cancellation_reason: str = Field(min_length=3, max_length=500)


# =====================================================
# DEPARTMENTS
# =====================================================

@router.get("/departments")
def list_departments(
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    departments = db.query(Department).order_by(
        Department.department_name
    ).all()

    return [
        {
            "department_id": department.department_id,
            "department_name": department.department_name,
            "description": department.description
        }
        for department in departments
    ]


# =====================================================
# DOCTORS
# =====================================================

@router.get("/doctors")
def list_doctors(
    department_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    doctor_role = get_doctor_role(db)

    query = db.query(User, Department).join(
        Department,
        User.department_id == Department.department_id
    ).filter(
        User.role_id == doctor_role.role_id,
        User.is_active.is_(True)
    )

    if department_id:
        query = query.filter(User.department_id == department_id)

    rows = query.order_by(User.name).all()

    return [
        {
            "doctor_id": doctor.user_id,
            "doctor_name": doctor.name,
            "department_id": department.department_id,
            "department_name": department.department_name
        }
        for doctor, department in rows
    ]


# =====================================================
# AVAILABLE SLOTS
# =====================================================

@router.get("/available-slots")
def list_available_slots(
    doctor_id: int = Query(gt=0),
    slot_date: date = Query(),
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    if slot_date < date.today():
        raise HTTPException(
            status_code=400,
            detail="Choose today or a future date."
        )

    doctor_role = get_doctor_role(db)

    doctor = db.query(User).filter(
        User.user_id == doctor_id,
        User.role_id == doctor_role.role_id,
        User.is_active.is_(True)
    ).first()

    if not doctor:
        raise HTTPException(
            status_code=404,
            detail="Doctor not found or inactive."
        )

    schedules = db.query(DoctorSchedule).filter(
        DoctorSchedule.doctor_id == doctor_id
    ).all()

    schedule_ids = [item.schedule_id for item in schedules]

    if not schedule_ids:
        return []

    slots = db.query(TimeSlot).filter(
        TimeSlot.schedule_id.in_(schedule_ids),
        TimeSlot.slot_date == slot_date,
        TimeSlot.is_available.is_(True)
    ).order_by(TimeSlot.start_time).all()

    now = datetime.now()
    available = []

    for slot in slots:
        appointment_time = datetime.combine(
            slot.slot_date,
            slot.start_time
        )

        if appointment_time <= now:
            continue

        if is_doctor_on_leave(db, doctor_id, slot):
            continue

        available.append({
            "slot_id": slot.slot_id,
            "doctor_id": doctor_id,
            "slot_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"),
            "end_time": slot.end_time.strftime("%H:%M")
        })

    return available


# =====================================================
# BOOK APPOINTMENT
# =====================================================

@router.post("/appointments", status_code=201)
def book_appointment(
    payload: PatientBookingCreate,
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    patient = get_patient(db, patient_user)

    slot = db.query(TimeSlot).filter(
        TimeSlot.slot_id == payload.slot_id
    ).with_for_update().first()

    if not slot:
        raise HTTPException(
            status_code=404,
            detail="Selected time slot was not found."
        )

    schedule = db.query(DoctorSchedule).filter(
        DoctorSchedule.schedule_id == slot.schedule_id
    ).first()

    if not schedule:
        raise HTTPException(
            status_code=404,
            detail="Doctor schedule not found."
        )

    doctor = db.query(User).filter(
        User.user_id == schedule.doctor_id,
        User.is_active.is_(True)
    ).first()

    if not doctor:
        raise HTTPException(
            status_code=404,
            detail="Doctor is unavailable."
        )

    if slot.slot_date < date.today() or (
        slot.slot_date == date.today()
        and slot.start_time <= datetime.now().time()
    ):
        raise HTTPException(
            status_code=409,
            detail="This appointment time has already passed."
        )

    if not slot.is_available:
        raise HTTPException(
            status_code=409,
            detail="This slot has already been booked."
        )

    if is_doctor_on_leave(db, doctor.user_id, slot):
        raise HTTPException(
            status_code=409,
            detail="The doctor is on leave during this time."
        )

    status = db.query(AppointmentStatus).filter(
        func.lower(AppointmentStatus.status_name) == "confirmed"
    ).first()

    if not status:
        status = db.query(AppointmentStatus).filter(
            func.lower(AppointmentStatus.status_name) == "pending"
        ).first()

    if not status:
        raise HTTPException(
            status_code=500,
            detail="Appointment statuses are not configured."
        )

    slot.is_available = False

    next_number = db.query(Appointment).count() + 1
    op_number = f"OP-{next_number:03d}"

    while db.query(Appointment).filter(
        Appointment.op_number == op_number
    ).first():
        next_number += 1
        op_number = f"OP-{next_number:03d}"

    appointment = Appointment(
        patient_id=patient.patient_id,
        doctor_id=doctor.user_id,
        slot_id=slot.slot_id,
        status_id=status.status_id,
        booked_by_user_id=patient_user.user_id,
        op_number=op_number
    )

    db.add(appointment)

    try:
        db.commit()
        db.refresh(appointment)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Booking could not be completed. Refresh and try another slot."
        )

    return {
        "message": "Appointment booked successfully.",
        "appointment_id": appointment.appointment_id,
        "op_number": appointment.op_number,
        "doctor_name": doctor.name,
        "appointment_date": slot.slot_date.isoformat(),
        "start_time": slot.start_time.strftime("%H:%M"),
        "end_time": slot.end_time.strftime("%H:%M"),
        "status": status.status_name
    }


# =====================================================
# MY APPOINTMENTS
# =====================================================

@router.get("/appointments")
def list_my_appointments(
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    patient = get_patient(db, patient_user)

    rows = db.query(
        Appointment,
        User,
        TimeSlot,
        AppointmentStatus,
        Department
    ).join(
        User,
        Appointment.doctor_id == User.user_id
    ).join(
        TimeSlot,
        Appointment.slot_id == TimeSlot.slot_id
    ).join(
        AppointmentStatus,
        Appointment.status_id == AppointmentStatus.status_id
    ).outerjoin(
        Department,
        User.department_id == Department.department_id
    ).filter(
        Appointment.patient_id == patient.patient_id
    ).order_by(
        TimeSlot.slot_date.desc(),
        TimeSlot.start_time.desc()
    ).all()

    appointments = []

    for appointment, doctor, slot, status, department in rows:
        appointments.append({
            "appointment_id": appointment.appointment_id,
            "op_number": appointment.op_number,
            "doctor_id": doctor.user_id,
            "doctor_name": doctor.name,
            "department_name": (
                department.department_name if department else None
            ),
            "appointment_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"),
            "end_time": slot.end_time.strftime("%H:%M"),
            "status": status.status_name
        })

    return {
        "total": len(appointments),
        "appointments": appointments
    }


# =====================================================
# CANCEL APPOINTMENT
# =====================================================

@router.post("/appointments/{appointment_id}/cancel")
def cancel_my_appointment(
    appointment_id: int,
    payload: PatientCancellation,
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    patient = get_patient(db, patient_user)

    appointment = db.query(Appointment).filter(
        Appointment.appointment_id == appointment_id,
        Appointment.patient_id == patient.patient_id
    ).with_for_update().first()

    if not appointment:
        raise HTTPException(
            status_code=404,
            detail="Appointment not found."
        )

    status = db.query(AppointmentStatus).filter(
        AppointmentStatus.status_id == appointment.status_id
    ).first()

    if not status or status.status_name.lower() in [
        "cancelled", "canceled"
    ]:
        raise HTTPException(
            status_code=409,
            detail="This appointment is already cancelled."
        )

    if status.status_name.lower() == "completed":
        raise HTTPException(
            status_code=409,
            detail="Completed appointments cannot be cancelled."
        )

    slot = db.query(TimeSlot).filter(
        TimeSlot.slot_id == appointment.slot_id
    ).with_for_update().first()

    if not slot:
        raise HTTPException(
            status_code=404,
            detail="Appointment time slot not found."
        )

    appointment_time = datetime.combine(
        slot.slot_date,
        slot.start_time
    )

    if appointment_time - datetime.now() < timedelta(hours=1):
        raise HTTPException(
            status_code=400,
            detail="Cancellation is allowed only at least one hour before the appointment."
        )

    cancelled_status = db.query(AppointmentStatus).filter(
        func.lower(AppointmentStatus.status_name).in_(
            ["cancelled", "canceled"]
        )
    ).first()

    if not cancelled_status:
        raise HTTPException(
            status_code=500,
            detail="Cancelled status is not configured."
        )

    cancellation = Cancellation(
        appointment_id=appointment.appointment_id,
        cancelled_by_user_id=patient_user.user_id,
        cancellation_reason=payload.cancellation_reason.strip()
    )

    appointment.status_id = cancelled_status.status_id

    other_active = db.query(Appointment).join(
        AppointmentStatus,
        Appointment.status_id == AppointmentStatus.status_id
    ).filter(
        Appointment.slot_id == slot.slot_id,
        Appointment.appointment_id != appointment.appointment_id,
        func.lower(AppointmentStatus.status_name).notin_(
            ["cancelled", "canceled"]
        )
    ).first()

    if not other_active:
        slot.is_available = True

    db.add(cancellation)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to cancel this appointment."
        )

    return {
        "message": "Appointment cancelled successfully."
    }


# =====================================================
# MEDICAL HISTORY
# =====================================================

@router.get("/medical-history")
def get_my_medical_history(
    db: Session = Depends(get_db),
    patient_user: User = Depends(require_role("Patient"))
):
    patient = get_patient(db, patient_user)

    rows = db.query(
        Appointment,
        User,
        TimeSlot,
        AppointmentStatus,
        Consultation
    ).join(
        User,
        Appointment.doctor_id == User.user_id
    ).join(
        TimeSlot,
        Appointment.slot_id == TimeSlot.slot_id
    ).join(
        AppointmentStatus,
        Appointment.status_id == AppointmentStatus.status_id
    ).outerjoin(
        Consultation,
        Consultation.appointment_id == Appointment.appointment_id
    ).filter(
        Appointment.patient_id == patient.patient_id
    ).order_by(
        TimeSlot.slot_date.desc(),
        TimeSlot.start_time.desc()
    ).all()

    records = []

    for appointment, doctor, slot, status, consultation in rows:
        prescriptions = []

        if consultation:
            prescription_rows = db.query(Prescription).filter(
                Prescription.consultation_id == consultation.consultation_id
            ).order_by(
                Prescription.prescribed_at.desc()
            ).all()

            for prescription in prescription_rows:
                items = db.query(PrescriptionItem).filter(
                    PrescriptionItem.prescription_id == prescription.prescription_id
                ).all()

                prescriptions.append({
                    "prescription_id": prescription.prescription_id,
                    "prescribed_at": (
                        prescription.prescribed_at.isoformat()
                        if prescription.prescribed_at else None
                    ),
                    "instructions": prescription.instructions,
                    "items": [
                        {
                            "medicine_name": item.medicine_name,
                            "dosage": item.dosage,
                            "frequency": item.frequency,
                            "duration": item.duration,
                            "instructions": item.instructions
                        }
                        for item in items
                    ]
                })

        records.append({
            "appointment_id": appointment.appointment_id,
            "op_number": appointment.op_number,
            "doctor_name": doctor.name,
            "appointment_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"),
            "end_time": slot.end_time.strftime("%H:%M"),
            "status": status.status_name,
            "has_consultation": consultation is not None,
            "symptoms": consultation.symptoms if consultation else None,
            "diagnosis": consultation.diagnosis if consultation else None,
            "treatment_plan": (
                consultation.treatment_plan if consultation else None
            ),
            "consultation_notes": (
                consultation.consultation_notes if consultation else None
            ),
            "followup_date": (
                consultation.followup_date.isoformat()
                if consultation and consultation.followup_date else None
            ),
            "prescriptions": prescriptions
        })

    return {
        "total": len(records),
        "records": records
    }
