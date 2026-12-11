import { Decimal } from 'decimal.js';
import type { MachineCategory, MachineOperatingStatus } from './production.types.js';

export interface MachineScheduleSnapshot {
  id: number;
  machineCode: string;
  name: string;
  machineType: string;
  machineCategory: MachineCategory;
  printingTechnology: string;
  isActive: boolean;
  operatingStatus: MachineOperatingStatus;
  capacityPerHour: number | null;
  capacityUnit: string;
  setupDurationMinutes: number;
  maxWidthInch: number | null;
  maxHeightInch: number | null;
  operatingHours?: {
    startHour?: string;
    endHour?: string;
    closedWeekdays?: number[];
  } | null;
}

export interface ScheduleConflict {
  severity: 'hard_conflict' | 'soft_conflict';
  code: string;
  messageEn: string;
  messageBn: string;
  conflictingEntityId?: number | null;
}

export interface ExistingScheduleSlot {
  id: number;
  jobCardId: number;
  jobCardNumber: string;
  machineId: number | null;
  assignedStaffId: number | null;
  scheduledStart: Date;
  scheduledEnd: Date;
  scheduleStatus: string;
}

export interface MachineWindowSlot {
  id: number;
  machineId: number;
  windowType: 'maintenance' | 'downtime' | 'unavailable' | 'available_override';
  startsAt: Date;
  endsAt: Date | null;
  status: string;
  notes: string;
}

export function getDhakaHourMinuteWeekday(date: Date): {
  hour: number;
  minute: number;
  weekday: number;
  dateStr: string;
} {
  // Asia/Dhaka is permanently UTC+6 (no DST)
  const dhakaMs = date.getTime() + 6 * 3600 * 1000;
  const d = new Date(dhakaMs);
  return {
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),
    dateStr: d.toISOString().slice(0, 10),
  };
}

export function parseHhMmMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function evaluateMachineCompatibility(params: {
  machine: MachineScheduleSnapshot;
  operationType: string;
  printingMethod?: string | null;
  requiredSheetWidthInch?: number | null;
  requiredSheetHeightInch?: number | null;
}): { compatible: boolean; reasonEn: string | null } {
  const { machine, operationType, printingMethod } = params;
  if (!machine.isActive) {
    return { compatible: false, reasonEn: `Machine ${machine.name} is inactive.` };
  }
  if (machine.operatingStatus === 'out_of_service' || machine.operatingStatus === 'under_maintenance') {
    return {
      compatible: false,
      reasonEn: `Machine ${machine.name} is currently ${machine.operatingStatus.replace(/_/g, ' ')}.`,
    };
  }

  const op = operationType.toLowerCase();
  if (op.includes('large_format') && machine.machineCategory !== 'large_format_printer' && machine.machineType !== 'large_format') {
    return { compatible: false, reasonEn: `Machine ${machine.name} is not a large-format printer.` };
  }
  if (op === 'offset_printing' && !['offset_press', 'other'].includes(machine.machineCategory) && machine.machineType !== 'offset') {
    return { compatible: false, reasonEn: `Machine ${machine.name} is not an offset printing press.` };
  }
  if (op === 'digital_printing' && !['digital_press', 'other'].includes(machine.machineCategory) && machine.machineType !== 'digital') {
    return { compatible: false, reasonEn: `Machine ${machine.name} is not a digital press.` };
  }
  if (
    printingMethod === 'large_format' &&
    op.includes('print') &&
    machine.machineType !== 'large_format' &&
    machine.machineCategory !== 'large_format_printer'
  ) {
    return { compatible: false, reasonEn: `Large-format jobs require a wide-format machine.` };
  }

  if (
    params.requiredSheetWidthInch &&
    params.requiredSheetHeightInch &&
    machine.maxWidthInch &&
    machine.maxHeightInch
  ) {
    const reqShort = Math.min(params.requiredSheetWidthInch, params.requiredSheetHeightInch);
    const reqLong = Math.max(params.requiredSheetWidthInch, params.requiredSheetHeightInch);
    const machShort = Math.min(machine.maxWidthInch, machine.maxHeightInch);
    const machLong = Math.max(machine.maxWidthInch, machine.maxHeightInch);
    if (reqShort > machShort || reqLong > machLong) {
      return {
        compatible: false,
        reasonEn: `Required sheet (${reqShort}"x${reqLong}") exceeds machine max capacity (${machShort}"x${machLong}").`,
      };
    }
  }

  return { compatible: true, reasonEn: null };
}

export function estimateProductionDurationMinutes(params: {
  workloadUnits: number;
  capacityPerHour: number | null;
  setupDurationMinutes: number;
}): {
  status: 'calculated' | 'unavailable';
  estimatedMinutes: number | null;
  runMinutes: number | null;
  setupMinutes: number;
  noteEn: string;
} {
  if (!params.capacityPerHour || params.capacityPerHour <= 0) {
    return {
      status: 'unavailable',
      estimatedMinutes: null,
      runMinutes: null,
      setupMinutes: params.setupDurationMinutes,
      noteEn: 'Machine throughput capacity per hour is not configured; manual duration applies.',
    };
  }
  const safeWorkload = Math.max(1, params.workloadUnits);
  const runMins = new Decimal(safeWorkload)
    .div(params.capacityPerHour)
    .mul(60)
    .ceil()
    .toNumber();
  const total = Math.max(15, params.setupDurationMinutes + runMins);
  return {
    status: 'calculated',
    estimatedMinutes: total,
    runMinutes: runMins,
    setupMinutes: params.setupDurationMinutes,
    noteEn: `Setup ${params.setupDurationMinutes}m + Run ${runMins}m at ${params.capacityPerHour}/hr.`,
  };
}

export function detectScheduleConflicts(params: {
  proposedStart: Date;
  proposedEnd: Date;
  scheduleIdToIgnore?: number | null;
  jobCardId: number;
  jobCardIsOnHold: boolean;
  jobReleaseEligible: boolean;
  dependencyIncomplete: boolean;
  machine: MachineScheduleSnapshot | null;
  assignedStaffId: number | null;
  operationType?: string;
  existingSchedules: ExistingScheduleSlot[];
  machineWindows: MachineWindowSlot[];
  defaultShopStartHour?: string;
  defaultShopEndHour?: string;
}): {
  valid: boolean;
  canProceedWithSoftOverride: boolean;
  conflicts: ScheduleConflict[];
} {
  const conflicts: ScheduleConflict[] = [];

  if (Number.isNaN(params.proposedStart.getTime()) || Number.isNaN(params.proposedEnd.getTime())) {
    conflicts.push({
      severity: 'hard_conflict',
      code: 'INVALID_DATETIME',
      messageEn: 'Scheduled start and end times must be valid ISO/datetime values.',
      messageBn: 'নির্ধারিত শুরু ও শেষের সময় সঠিক হতে হবে।',
    });
    return { valid: false, canProceedWithSoftOverride: false, conflicts };
  }

  if (params.proposedEnd.getTime() <= params.proposedStart.getTime()) {
    conflicts.push({
      severity: 'hard_conflict',
      code: 'END_BEFORE_START',
      messageEn: 'Scheduled end time must be after scheduled start time.',
      messageBn: 'শেষের সময় অবশ্যই শুরুর সময়ের পর হতে হবে।',
    });
  }

  if (params.jobCardIsOnHold) {
    conflicts.push({
      severity: 'hard_conflict',
      code: 'JOB_CARD_ON_HOLD',
      messageEn: 'Cannot schedule a job card that is currently on hold.',
      messageBn: 'হোল্ড থাকা জব কার্ড শিডিউল করা যাবে না।',
    });
  }

  if (!params.jobReleaseEligible) {
    conflicts.push({
      severity: 'soft_conflict',
      code: 'JOB_NOT_RELEASE_ELIGIBLE',
      messageEn: 'Order/artwork/advance release prerequisites are not yet cleared (planning slot only).',
      messageBn: 'আর্টওয়ার্ক বা অগ্রিম অনুমোদন এখনো অসম্পূর্ণ (শুধুমাত্র পরিকল্পনা)।',
    });
  }

  if (params.dependencyIncomplete) {
    conflicts.push({
      severity: 'soft_conflict',
      code: 'DEPENDENCY_TASK_INCOMPLETE',
      messageEn: 'Prerequisite upstream task is not yet completed.',
      messageBn: 'পূর্ববর্তী নির্ভরশীল কাজ এখনো সম্পন্ন হয়নি।',
    });
  }

  // Shop / Machine Operating Hours Check (Asia/Dhaka)
  const startDhaka = getDhakaHourMinuteWeekday(params.proposedStart);
  const endDhaka = getDhakaHourMinuteWeekday(params.proposedEnd);
  const startMinutes = startDhaka.hour * 60 + startDhaka.minute;
  const endMinutes = endDhaka.hour * 60 + endDhaka.minute;
  const shopStart = parseHhMmMinutes(
    params.machine?.operatingHours?.startHour || params.defaultShopStartHour || '09:00',
  );
  const shopEnd = parseHhMmMinutes(
    params.machine?.operatingHours?.endHour || params.defaultShopEndHour || '21:00',
  );
  const closedDays = params.machine?.operatingHours?.closedWeekdays ?? [];

  if (closedDays.includes(startDhaka.weekday)) {
    conflicts.push({
      severity: 'soft_conflict',
      code: 'CLOSED_OPERATING_DAY',
      messageEn: 'Selected date falls on a configured closed shop/machine day in Asia/Dhaka.',
      messageBn: 'নির্বাচিত তারিখটি বন্ধ কর্মদিবসের মধ্যে পড়েছে।',
    });
  }
  if (startDhaka.dateStr === endDhaka.dateStr && (startMinutes < shopStart || endMinutes > shopEnd)) {
    conflicts.push({
      severity: 'soft_conflict',
      code: 'OUTSIDE_OPERATING_HOURS',
      messageEn: 'Scheduled time extends outside standard shop operating hours (Asia/Dhaka).',
      messageBn: 'নির্ধারিত সময় প্রতিষ্ঠানের কার্যঘণ্টার বাইরে পড়েছে।',
    });
  }

  // Machine checks
  if (params.machine) {
    const compat = evaluateMachineCompatibility({
      machine: params.machine,
      operationType: params.operationType || 'general',
    });
    if (!compat.compatible) {
      conflicts.push({
        severity: 'hard_conflict',
        code: 'MACHINE_INCOMPATIBLE_OR_DOWN',
        messageEn: compat.reasonEn || 'Selected machine is incompatible or unavailable.',
        messageBn: 'নির্বাচিত মেশিনটি এই কাজের জন্য অনুপযুক্ত বা অকার্যকর।',
        conflictingEntityId: params.machine.id,
      });
    }

    for (const win of params.machineWindows) {
      if (win.machineId !== params.machine.id) continue;
      if (!['scheduled', 'active'].includes(win.status)) continue;
      if (win.windowType === 'available_override') continue;
      const winEnd = win.endsAt ? win.endsAt.getTime() : Number.MAX_SAFE_INTEGER;
      if (params.proposedStart.getTime() < winEnd && params.proposedEnd.getTime() > win.startsAt.getTime()) {
        conflicts.push({
          severity: 'hard_conflict',
          code: 'MACHINE_MAINTENANCE_OR_DOWNTIME',
          messageEn: `Machine ${params.machine.name} has an overlapping ${win.windowType} window: ${win.notes}`,
          messageBn: `${params.machine.name} মেশিনে ওই সময়ে মেইনটেন্যান্স বা ডাউনটাইম নির্ধারিত রয়েছে।`,
          conflictingEntityId: win.id,
        });
      }
    }

    for (const slot of params.existingSchedules) {
      if (params.scheduleIdToIgnore && slot.id === params.scheduleIdToIgnore) continue;
      if (['cancelled', 'completed', 'rescheduled'].includes(slot.scheduleStatus)) continue;
      if (slot.machineId === params.machine.id) {
        if (
          params.proposedStart.getTime() < slot.scheduledEnd.getTime() &&
          params.proposedEnd.getTime() > slot.scheduledStart.getTime()
        ) {
          conflicts.push({
            severity: 'hard_conflict',
            code: 'MACHINE_DOUBLE_BOOKED',
            messageEn: `Machine ${params.machine.name} is already scheduled for ${slot.jobCardNumber}.`,
            messageBn: `${params.machine.name} মেশিনটি ইতিমধ্যে ${slot.jobCardNumber} জবে বরাদ্দ রয়েছে।`,
            conflictingEntityId: slot.id,
          });
        }
      }
    }
  }

  // Staff overlap checks
  if (params.assignedStaffId) {
    for (const slot of params.existingSchedules) {
      if (params.scheduleIdToIgnore && slot.id === params.scheduleIdToIgnore) continue;
      if (['cancelled', 'completed', 'rescheduled'].includes(slot.scheduleStatus)) continue;
      if (slot.assignedStaffId === params.assignedStaffId) {
        if (
          params.proposedStart.getTime() < slot.scheduledEnd.getTime() &&
          params.proposedEnd.getTime() > slot.scheduledStart.getTime()
        ) {
          conflicts.push({
            severity: 'hard_conflict',
            code: 'STAFF_DOUBLE_BOOKED',
            messageEn: `Assigned operator already has an overlapping schedule (${slot.jobCardNumber}).`,
            messageBn: `নির্ধারিত অপারেটর ওই সময়ে অন্য একটি কাজে (${slot.jobCardNumber}) যুক্ত আছেন।`,
            conflictingEntityId: slot.id,
          });
        }
      }
    }
  }

  const hasHard = conflicts.some((c) => c.severity === 'hard_conflict');
  return {
    valid: conflicts.length === 0,
    canProceedWithSoftOverride: !hasHard,
    conflicts,
  };
}
