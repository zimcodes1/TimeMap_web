import { useEffect, useMemo, useState, useCallback } from "react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import {
	Calendar,
	Clock,
	MapPin,
	Users,
	GraduationCap,
	Building2,
	Info,
	CheckCircle2,
	Pencil,
	Ban,
	AlertCircle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cancelExamEvent, shiftExamEvent, type OptimizedExamEvent } from "@/api/main/examOptimizerAPI";
import { formatTime5 } from "@/utils/examTimeframeGrouping";
import { getEffectiveExamPeriod } from "@/api/main/semestersAPI";
import { getVenueAvailabilityAPI } from "@/api/main/venuesAPI";

interface ExamEventDetailModalProps {
	isOpen: boolean;
	onClose: () => void;
	event: OptimizedExamEvent | null;
	canManage?: boolean;
	runId?: string | number | null;
	semesterId?: string | number | null;
}

// Add minutes to a "HH:MM" or "HH:MM:SS" string, returns "HH:MM:SS"
function addMinutesToTime(timeStr: string, minutes: number): string {
	const [h, m] = timeStr.split(":").map(Number);
	const total = h * 60 + m + minutes;
	const rh = Math.floor(total / 60) % 24;
	const rm = total % 60;
	return `${String(rh).padStart(2, "0")}:${String(rm).padStart(2, "0")}:00`;
}


export function ExamEventDetailModal({
	isOpen,
	onClose,
	event,
	canManage = false,
	runId,
	semesterId,
}: ExamEventDetailModalProps) {
	const queryClient = useQueryClient();
	const [shiftOpen, setShiftOpen] = useState(false);
	const [cancelOpen, setCancelOpen] = useState(false);
	const [newDate, setNewDate] = useState("");
	const [newStart, setNewStart] = useState("");
	const [reason, setReason] = useState("");
	const [actionLoading, setActionLoading] = useState(false);

	// Exam period bounds
	const [examPeriodMin, setExamPeriodMin] = useState<string | null>(null);
	const [examPeriodMax, setExamPeriodMax] = useState<string | null>(null);

	// Available start slots for the selected date
	const [slotsLoading, setSlotsLoading] = useState(false);
	const [availableStarts, setAvailableStarts] = useState<string[]>([]);
	const [slotsError, setSlotsError] = useState<string | null>(null);

	const today = useMemo(() => {
		const now = new Date();
		return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
	}, []);

	// Fetch exam period bounds + initial slots when shift modal opens
	useEffect(() => {
		if (!shiftOpen) return;
		if (semesterId) {
			getEffectiveExamPeriod(semesterId).then((p) => {
				setExamPeriodMin(p.effectiveStartDate || null);
				setExamPeriodMax(p.effectiveEndDate || null);
			}).catch(() => {
				setExamPeriodMin(null);
				setExamPeriodMax(null);
			});
		}
		// Pre-load slots for the event's current date
		if (event?.date) fetchSlots(event.date);
	// fetchSlots is stable (useCallback on event); event/semesterId don't change while modal is open
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [shiftOpen]);

	// Fetch available start slots whenever the date changes
	const fetchSlots = useCallback(async (date: string) => {
		if (!event || !date) return;
		const venueIds = event.venues.map((v) => String(v.venue_id)).filter(Boolean);
		if (!venueIds.length) return;
		const durationMins = event.duration_minutes;

		setSlotsLoading(true);
		setSlotsError(null);
		setAvailableStarts([]);

		try {
			// Fetch availability for all venues in parallel
			const results = await Promise.all(
				venueIds.map((id) => getVenueAvailabilityAPI(id, { date }))
			);

			// Build a merged set of booked windows across all venues
			const allBooked = results.flatMap((r) => r.booked_slots || []);

			// Operating window: 08:00 – 18:00, step every 30 min
			const candidates: string[] = [];
			for (let h = 8; h < 18; h++) {
				for (const m of [0, 30]) {
					const start = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
					const end = addMinutesToTime(start, durationMins);
					// End must be ≤ 18:00
					if (end > "18:00:00") break;
					// Must not overlap any booked slot across any venue
					const clashes = allBooked.some(
						(b) => start < b.end && end > b.start
					);
					if (!clashes) candidates.push(start);
				}
			}
			setAvailableStarts(candidates);
		} catch {
			setSlotsError("Could not load venue availability for this date.");
		} finally {
			setSlotsLoading(false);
		}
	}, [event]);

	useEffect(() => {
		if (event) {
			setNewDate(event.date);
			setNewStart(event.start_time.slice(0, 5));
			setReason("");
			setAvailableStarts([]);
			setSlotsError(null);
		}
	}, [event]);
	if (!event) return null;
	const effectiveRunId = event.run_id ?? runId;
	const originalDate = event.original_date || event.date;
	const now = new Date();
	const currentTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:00`;
	const isPastExam = Boolean(event.date) && (
		event.date < today ||
		(event.date === today && Boolean(event.end_time && event.end_time.slice(0, 8) < currentTimeStr))
	);
	const canAct = canManage && Boolean(effectiveRunId) && event.status !== "cancelled" && !isPastExam;

	// Derived end time from fixed duration
	const newEnd = newStart ? addMinutesToTime(newStart, event.duration_minutes) : "";

	// Date validation
	const dateTooEarly = Boolean(newDate && newDate < today);
	const dateBeforeExamPeriod = Boolean(newDate && examPeriodMin && newDate < examPeriodMin);
	const dateAfterExamPeriod = Boolean(newDate && examPeriodMax && newDate > examPeriodMax);
	const dateError = dateTooEarly
		? "Cannot shift to a past date."
		: dateBeforeExamPeriod
			? `Date must be on or after the exam period start (${examPeriodMin}).`
			: dateAfterExamPeriod
				? `Date must be on or before the exam period end (${examPeriodMax}).`
				: null;

	// Start time validation
	const startNotAvailable = Boolean(newStart && availableStarts.length > 0 && !availableStarts.includes(`${newStart}:00`) && !availableStarts.includes(newStart));
	const startError = startNotAvailable ? "This start time conflicts with an existing booking at one or more exam venues." : null;

	const canSubmitShift = Boolean(
		newDate && newStart && !dateError && !startError && !slotsLoading && !actionLoading
	);

	const completeAction = async () => {
		await queryClient.invalidateQueries({ queryKey: ["scheduling", "exam-optimizer"] });
		await queryClient.invalidateQueries({ queryKey: ["scheduling", "exam-optimizer-access"] });
		await queryClient.invalidateQueries({ queryKey: ["exam-optimizer-run"] });
		await queryClient.invalidateQueries({ queryKey: ["exam-optimizer-runs"] });
		setShiftOpen(false);
		setCancelOpen(false);
		onClose();
	};
	const submitShift = async () => {
		if (!effectiveRunId || !canSubmitShift) return;
		setActionLoading(true);
		try {
			await shiftExamEvent(effectiveRunId, { course_id: event.course_id, original_date: originalDate, new_date: newDate, new_start_time: newStart, new_end_time: newEnd, reason });
			toast.success("Exam shifted successfully.");
			await completeAction();
		} catch (error: any) {
			toast.error(error?.response?.data?.detail || "Could not shift this exam.");
		} finally { setActionLoading(false); }
	};
	const submitCancel = async () => {
		if (!effectiveRunId) return;
		setActionLoading(true);
		try {
			await cancelExamEvent(effectiveRunId, { course_id: event.course_id, original_date: originalDate, reason });
			toast.success("Exam cancelled successfully.");
			await completeAction();
		} catch (error: any) {
			toast.error(error?.response?.data?.detail || "Could not cancel this exam.");
		} finally { setActionLoading(false); }
	};

	const examTypeBadgeVariant =
		event.exam_type === "cbt"
			? "success"
			: event.exam_type === "lab_practical"
				? "warning"
				: "info";

	const examTypeLabel =
		event.exam_type === "cbt"
			? "CBT Examination"
			: event.exam_type === "lab_practical"
				? "Lab Practical"
				: "Written Examination";

	const dateObj = new Date(`${event.date}T12:00:00`);
	const formattedDate = dateObj.toLocaleDateString(undefined, {
		weekday: "long",
		day: "numeric",
		month: "long",
		year: "numeric",
	});

	const durationHours = (event.duration_minutes / 60)
		.toFixed(1)
		.replace(/\.0$/, "");

	return (
		<>
		<Modal
			isOpen={isOpen}
			onClose={onClose}
			size="lg"
			title={
				<div className="flex items-center gap-2 flex-wrap">
					<span className="text-xl font-bold font-mono text-primary">
						{event.course_code}
					</span>
					<span className="text-base font-semibold text-text-main line-clamp-1">
						{event.course_title}
					</span>
				</div>
			}
			description={
				<div className="flex items-center gap-2 mt-1 flex-wrap">
					<Badge variant="secondary" className="font-bold text-xs">
						{event.course_level} Level
					</Badge>
					<Badge variant={examTypeBadgeVariant} className="text-xs">
						{examTypeLabel}
					</Badge>
					{event.joined_courses && event.joined_courses.length > 0 && (
						<Badge
							variant="outline"
							className="text-xs border-primary/40 text-primary"
						>
							Joined Session: {event.joined_courses.join(", ")}
						</Badge>
					)}
				</div>
			}
			footer={
				<div className="flex w-full items-center justify-between gap-2">
					{canAct ? <div className="flex gap-2">
						<Button variant="outline" size="sm" onClick={() => setShiftOpen(true)}><Pencil size={14} className="mr-1.5" />Shift</Button>
						<Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}><Ban size={14} className="mr-1.5" />Cancel exam</Button>
					</div> : <span />}
					<Button variant="outline" size="sm" onClick={onClose} className="px-5">Close</Button>
				</div>
			}
		>
			<div className="space-y-5 py-1">
				{/* Schedule & Timing Card */}
				{event.status && event.status !== "scheduled" && <Badge variant={event.status === "cancelled" ? "danger" : "warning"} className="capitalize">{event.status}</Badge>}
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-raised border border-border">
					<div className="flex items-start gap-2.5">
						<Calendar size={16} className="text-primary mt-0.5 shrink-0" />
						<div>
							<Text variant="caption" color="muted" weight="medium">
								Examination Date
							</Text>
							<Text
								variant="body-sm"
								weight="semibold"
								className="text-text-main"
							>
								{formattedDate}
							</Text>
						</div>
					</div>

					<div className="flex items-start gap-2.5">
						<Clock size={16} className="text-primary mt-0.5 shrink-0" />
						<div>
							<Text variant="caption" color="muted" weight="medium">
								Time Window & Duration
							</Text>
							<Text
								variant="body-sm"
								weight="semibold"
								className="text-text-main"
							>
								{formatTime5(event.start_time)} – {formatTime5(event.end_time)}{" "}
								({event.duration_minutes} mins / {durationHours}h)
							</Text>
						</div>
					</div>
				</div>

				{/* Scope & Academic Metadata */}
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-raised border border-border">
					<div className="flex items-start gap-2.5">
						<GraduationCap
							size={16}
							className="text-text-muted mt-0.5 shrink-0"
						/>
						<div>
							<Text variant="caption" color="muted" weight="medium">
								Target Program
							</Text>
							<Text
								variant="body-sm"
								weight="semibold"
								className="text-text-main"
							>
								{event.program_name || "General / Multi-Program"}
							</Text>
						</div>
					</div>

					<div className="flex items-start gap-2.5">
						<Building2 size={16} className="text-text-muted mt-0.5 shrink-0" />
						<div>
							<Text variant="caption" color="muted" weight="medium">
								Department
							</Text>
							<Text
								variant="body-sm"
								weight="semibold"
								className="text-text-main"
							>
								{event.department_name || "School-wide / General"}
							</Text>
						</div>
					</div>
				</div>

				{/* Total Candidates */}
				<div className="flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/20">
					<div className="flex items-center gap-2">
						<Users size={18} className="text-primary" />
						<span className="text-sm font-semibold text-text-main">
							Total Registered Candidates:
						</span>
					</div>
					<Badge variant="primary" className="text-sm px-3 py-0.5 font-bold">
						{event.student_count} Candidates
					</Badge>
				</div>

				{/* Physical Venue Allocations */}
				<div className="space-y-2">
					<div className="flex items-center justify-between">
						<div className="flex items-center gap-1.5 text-xs font-bold text-text-main">
							<MapPin size={14} className="text-primary" />
							<span>Physical Room Allocations ({event.venues.length}):</span>
						</div>
						<span className="text-[11px] text-text-muted">
							{event.venues.length > 1
								? "Distributed Multi-Room Plan"
								: "Single Venue Allocation"}
						</span>
					</div>

					<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
						{event.venues.map((v) => (
							<div
								key={v.venue_id}
								className="p-3 rounded-xl bg-surface border border-border flex flex-col justify-between"
							>
								<div className="flex flex-col items-center justify-between mb-1.5">
									<span className="font-bold text-xs text-text-main flex items-center gap-1">
										<CheckCircle2
											size={12}
											className="text-emerald-500 shrink-0"
										/>
										<span className="truncate">{v.venue_name}</span>
									</span>
									<Badge
										variant="secondary"
										className="text-[10px] px-1.5 py-0 font-mono"
									>
										{v.students} Seats
									</Badge>
								</div>
								<div className="flex items-center justify-between text-[11px] text-text-muted pt-1 border-t border-border/50">
									<span>Turns: {v.turns || 1}</span>
									{event.exam_type === "cbt" && v.turns > 1 && (
										<span className="text-primary font-medium text-[10px]">
											Sequential Batches
										</span>
									)}
								</div>
							</div>
						))}
					</div>
				</div>

				{/* Optimizer Rationale */}
				{event.explanation && (
					<div className="p-3 rounded-xl bg-surface-raised border border-border/70 text-xs text-text-muted flex items-start gap-2">
						<Info size={14} className="text-primary mt-0.5 shrink-0" />
						<div>
							<span className="font-semibold text-text-main">
								Optimizer Rationale:{" "}
							</span>
							<span>{event.explanation}</span>
						</div>
					</div>
				)}
			</div>
		</Modal>
		<Modal
			isOpen={shiftOpen}
			onClose={() => setShiftOpen(false)}
			title="Shift exam"
			description={`Reschedule ${event.course_code} (${event.duration_minutes} min). Venues remain unchanged.`}
			footer={
				<>
					<Button variant="outline" onClick={() => setShiftOpen(false)}>Back</Button>
					<Button variant="primary" onClick={submitShift} disabled={!canSubmitShift}>
						{actionLoading ? "Shifting…" : "Confirm shift"}
					</Button>
				</>
			}
		>
			<div className="space-y-4">
				{/* Date picker */}
				<div>
					<Input
						label="New date"
						type="date"
						min={examPeriodMin || today}
						max={examPeriodMax || undefined}
						value={newDate}
						onChange={(e) => {
							setNewDate(e.target.value);
							setNewStart("");
							if (e.target.value) fetchSlots(e.target.value);
						}}
					/>
					{dateError && (
						<p className="mt-1.5 flex items-center gap-1.5 text-xs text-danger">
							<AlertCircle size={12} />{dateError}
						</p>
					)}
				</div>

				{/* Start time — slot picker */}
				<div>
					<div className="flex items-center gap-1.5 mb-2">
						<Clock size={13} className="text-primary" />
						<Text variant="caption" className="font-semibold text-text-main">Start Time</Text>
						{newStart && newEnd && (
							<span className="ml-auto text-[11px] text-primary font-medium">
								{newStart} → {newEnd.slice(0, 5)} ({event.duration_minutes} min)
							</span>
						)}
					</div>

					{!newDate || dateError ? (
						<div className="p-3 rounded-xl border border-dashed border-border/60 bg-surface-raised/20 text-center">
							<Text variant="caption" className="text-text-muted">Select a valid date first.</Text>
						</div>
					) : slotsLoading ? (
						<div className="p-3.5 rounded-xl border border-border bg-surface-raised/20 flex items-center justify-center gap-2 text-text-muted text-xs">
							<div className="w-3.5 h-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
							<span>Checking venue availability…</span>
						</div>
					) : slotsError ? (
						<div className="p-3 rounded-xl border border-danger/20 bg-danger/5 text-danger flex items-center gap-2 text-xs">
							<AlertCircle size={13} /><span>{slotsError}</span>
						</div>
					) : availableStarts.length === 0 ? (
						<div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-400 flex items-center gap-2 text-xs">
							<AlertCircle size={13} />
							<span>No available slots on this date — all venue windows are fully booked.</span>
						</div>
					) : (
						<div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
							{availableStarts.map((slot) => {
								const slotHHMM = slot.slice(0, 5);
								const endHHMM = addMinutesToTime(slot, event.duration_minutes).slice(0, 5);
								const isSelected = newStart === slotHHMM;
								return (
									<button
										key={slot}
										type="button"
										onClick={() => setNewStart(slotHHMM)}
										className={`p-2 rounded-xl border text-left transition-all ${
											isSelected
												? "border-primary bg-primary/10 ring-1 ring-primary"
												: "border-border bg-surface-raised hover:border-primary/50 hover:bg-surface-raised/80 cursor-pointer"
										}`}
									>
										<div className="flex items-center gap-1 mb-0.5">
											<Clock size={11} className={isSelected ? "text-primary" : "text-emerald-400"} />
											<span className={`text-xs font-semibold ${isSelected ? "text-primary" : "text-text-main"}`}>
												{slotHHMM}
											</span>
										</div>
										<span className="text-[10px] text-text-muted">→ {endHHMM}</span>
									</button>
								);
							})}
						</div>
					)}
					{startError && (
						<p className="mt-1.5 flex items-center gap-1.5 text-xs text-danger">
							<AlertCircle size={12} />{startError}
						</p>
					)}
				</div>

				<Input
					label="Reason (optional)"
					value={reason}
					onChange={(e) => setReason(e.target.value)}
					placeholder="Why is this exam being shifted?"
				/>
			</div>
		</Modal>
		<Modal isOpen={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel exam?" description={`This will cancel ${event.course_code} on ${event.date}. Affected users will be notified.`} footer={<><Button variant="outline" onClick={() => setCancelOpen(false)}>Keep exam</Button><Button variant="danger" onClick={submitCancel} disabled={actionLoading}>{actionLoading ? "Cancelling…" : "Confirm cancellation"}</Button></>}>
			<Input label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this exam being cancelled?" />
		</Modal>
		</>
	);
}
