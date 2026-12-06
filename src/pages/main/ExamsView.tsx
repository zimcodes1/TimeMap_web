import { useState, useMemo, useCallback } from "react";
import { TimetableDownloadMenu } from "@/components/schedules/TimetableDownloadMenu";
import {
	buildExamExportRows,
	exportExamTimetableCsv,
	exportExamTimetablePdf,
} from "@/utils/timetableExport";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TabSwitcher } from "@/components/ui/tabs";
import {
	LayoutGrid,
	RefreshCw,
	CalendarOff,
	CalendarDays,
	BadgeX,
	Loader2,
} from "lucide-react";
import type {
	TimetableEntry,
	LectureSession,
	ExamSitting,
	Program,
	Department,
	Faculty,
	Semester,
	User,
	EffectiveExamPeriod,
} from "@/types";
import type { WeekRange, WeekDayInfo } from "@/utils/semesterWeeks";
import { ExamPeriodBanner } from "@/components/exams/ExamPeriodBanner";
import { ExamMasterScheduleView } from "@/components/exams/ExamMasterScheduleView";
import { ExamCohortFilterBar } from "@/components/exams/ExamCohortFilterBar";
import { ExamCohortTimelineGrid } from "@/components/exams/ExamCohortTimelineGrid";
import { ExamEventDetailModal } from "@/components/exams/ExamEventDetailModal";
import type { OptimizedExamEvent } from "@/api/main/examOptimizerAPI";
import { Link } from "@tanstack/react-router";

interface ExamsViewProps {
	entries: TimetableEntry[] | undefined;
	entriesLoading?: boolean;
	isInitializing?: boolean;
	effectivePeriodLoading?: boolean;
	accessLoading?: boolean;
	sessions: LectureSession[] | undefined;
	sessionsLoading?: boolean;
	examSittings: ExamSitting[] | undefined;
	examSittingsLoading?: boolean;
	isRefetching?: boolean;
	currentUser?: User | null;
	effectiveExamPeriod?: EffectiveExamPeriod | null;
	faculties?: Faculty[];
	selectedFacultyId: string;
	onSelectFaculty: (facultyId: string) => void;
	departments?: Department[];
	selectedDepartmentId: string;
	onSelectDepartment: (deptId: string) => void;
	programs?: Program[];
	selectedProgramId: string;
	onSelectProgram: (programId: string) => void;
	selectedLevel: number | "ALL";
	onSelectLevel: (level: number | "ALL") => void;
	currentWeek: number;
	totalWeeks: number;
	onPreviousWeek: () => void;
	onNextWeek: () => void;
	onResetToCurrentWeek: () => void;
	isCurrentWeekActive: boolean;
	weekRange: WeekRange;
	weekDayDates: WeekDayInfo[];
	activeSemester?: Semester;
	onManualRefresh: () => void;
	onOpenCreateExamEntry: (
		defaultDay?: string,
		defaultDate?: string,
		defaultSlot?: { start: string; end: string },
	) => void;
	onOpenExamSitting: () => void;
	onShiftSessionTrigger: (session: LectureSession) => void;
	onOpenSetSchoolExamPeriod?: () => void;
	onOpenSetFacultyExamPeriod?: () => void;
	optimizedEvents: OptimizedExamEvent[];
	optimizerDiagnostics?: {
		scheduled?: number;
		unscheduled?: Array<{ course_code: string; reason: string }>;
	};
	canViewOptimizedTimetable: boolean;
	canOptimize: boolean;
	canManageEvents?: boolean;
	optimizedRunId?: string | number | null;
}

export default function ExamsView({
	entriesLoading = false,
	isInitializing = false,
	effectivePeriodLoading = false,
	accessLoading = false,
	isRefetching = false,
	currentUser,
	effectiveExamPeriod,
	faculties = [],
	selectedFacultyId,
	onSelectFaculty,
	departments = [],
	selectedDepartmentId,
	onSelectDepartment,
	programs = [],
	selectedProgramId,
	onSelectProgram,
	selectedLevel,
	onSelectLevel,
	currentWeek,
	totalWeeks,
	onPreviousWeek,
	onNextWeek,
	onResetToCurrentWeek,
	isCurrentWeekActive,
	weekRange,
	weekDayDates,
	activeSemester,
	onManualRefresh,
	onOpenSetSchoolExamPeriod,
	onOpenSetFacultyExamPeriod,
	optimizedEvents = [],
	optimizerDiagnostics,
	canViewOptimizedTimetable,
	canOptimize,
	canManageEvents = false,
	optimizedRunId,
}: ExamsViewProps) {
	// Active display view: Master Schedule (date rows + clustered timeframes) vs Cohort Timeline (horizontal continuous ruler)
	const [activeTab, setActiveTab] = useState<"master" | "timeline">("master");
	const [selectedModalEvent, setSelectedModalEvent] =
		useState<OptimizedExamEvent | null>(null);

	const isSchoolAdmin =
		currentUser?.role === "admin" &&
		(currentUser?.adminLevel === "school" ||
			currentUser?.adminLevel === "system");
	const isFacultyAdmin =
		currentUser?.role === "admin" && currentUser?.adminLevel === "faculty";
	const isDeptAdmin =
		currentUser?.role === "admin" && currentUser?.adminLevel === "department";
	const canOpenExamGenerator = isSchoolAdmin || canOptimize;

	const currentFaculty =
		faculties.find((f) => String(f.id) === String(selectedFacultyId)) ||
		faculties[0];
	const currentDept = departments.find(
		(d) => String(d.id) === String(selectedDepartmentId),
	);
	const currentProgram = programs.find(
		(p) => String(p.id) === String(selectedProgramId),
	);

	// Filter programs strictly in scope for this admin
	const programsInScope = useMemo(() => {
		return programs.filter((p) => {
			if (isDeptAdmin && currentUser?.departmentId) {
				return String(p.departmentId) === String(currentUser.departmentId);
			}
			if (isFacultyAdmin) {
				const facId = currentUser?.facultyId || selectedFacultyId;
				if (!facId) return true;
				if (p.facultyId) return String(p.facultyId) === String(facId);
				const dept = departments.find(
					(d) => String(d.id) === String(p.departmentId),
				);
				return dept ? String(dept.facultyId) === String(facId) : true;
			}
			if (isSchoolAdmin) {
				if (selectedDepartmentId && selectedDepartmentId !== "ALL") {
					return String(p.departmentId) === String(selectedDepartmentId);
				}
				if (selectedFacultyId) {
					if (p.facultyId)
						return String(p.facultyId) === String(selectedFacultyId);
					const dept = departments.find(
						(d) => String(d.id) === String(p.departmentId),
					);
					return dept
						? String(dept.facultyId) === String(selectedFacultyId)
						: true;
				}
				return true;
			}
			return true;
		});
	}, [
		programs,
		departments,
		isDeptAdmin,
		isFacultyAdmin,
		isSchoolAdmin,
		currentUser,
		selectedFacultyId,
		selectedDepartmentId,
	]);

	// All exam events strictly within this admin's scope (unaffected by cohort filters)
	const adminMasterEvents = useMemo(() => {
		return optimizedEvents.filter((event) => {
			if (isDeptAdmin && (currentUser?.departmentId || currentUser?.adminScopeId)) {
				const deptId = String(currentUser.departmentId || currentUser.adminScopeId);
				return (
					event.department_id == null ||
					String(event.department_id) === deptId
				);
			}
			if (isFacultyAdmin) {
				const facId = currentUser?.facultyId || currentUser?.adminScopeId;
				if (!facId) return true;
				if (event.department_id) {
					const dept = departments.find(
						(d) => String(d.id) === String(event.department_id),
					);
					if (dept && String(dept.facultyId) !== String(facId)) {
						return false;
					}
				}
				return true;
			}
			// For School / University / System admin: all events in school
			return true;
		});
	}, [optimizedEvents, departments, isDeptAdmin, isFacultyAdmin, currentUser]);

	// All programs strictly in scope for this admin (unaffected by cohort filters)
	const adminPrograms = useMemo(() => {
		return programs.filter((p) => {
			if (isDeptAdmin && (currentUser?.departmentId || currentUser?.adminScopeId)) {
				const deptId = String(currentUser.departmentId || currentUser.adminScopeId);
				return String(p.departmentId) === deptId;
			}
			if (isFacultyAdmin) {
				const facId = currentUser?.facultyId || currentUser?.adminScopeId;
				if (!facId) return true;
				if (p.facultyId) return String(p.facultyId) === String(facId);
				const dept = departments.find(
					(d) => String(d.id) === String(p.departmentId),
				);
				return dept ? String(dept.facultyId) === String(facId) : true;
			}
			return true;
		});
	}, [programs, departments, isDeptAdmin, isFacultyAdmin, currentUser]);

	// Filter exam events strictly in scope for this admin and active cohort selections
	const cohortEventsInScope = useMemo(() => {
		return optimizedEvents.filter((event) => {
			if (isDeptAdmin && currentUser?.departmentId) {
				return (
					event.department_id == null ||
					String(event.department_id) === String(currentUser.departmentId)
				);
			}
			if (isFacultyAdmin) {
				if (selectedDepartmentId && selectedDepartmentId !== "ALL") {
					return (
						event.department_id == null ||
						String(event.department_id) === String(selectedDepartmentId)
					);
				}
				return true;
			}
			if (isSchoolAdmin) {
				if (selectedDepartmentId && selectedDepartmentId !== "ALL") {
					return (
						event.department_id == null ||
						String(event.department_id) === String(selectedDepartmentId)
					);
				}
				if (selectedFacultyId && event.department_id) {
					const dept = departments.find(
						(d) => String(d.id) === String(event.department_id),
					);
					if (dept && String(dept.facultyId) !== String(selectedFacultyId)) {
						return false;
					}
				}
				return true;
			}
			return true;
		});
	}, [
		optimizedEvents,
		departments,
		isDeptAdmin,
		isFacultyAdmin,
		isSchoolAdmin,
		currentUser,
		selectedFacultyId,
		selectedDepartmentId,
	]);

	// Scope header display text
	const scopeTitle = useMemo(() => {
		if (isSchoolAdmin) {
			const facName = currentFaculty
				? `${currentFaculty.name} (${currentFaculty.code})`
				: "Faculty";
			if (
				selectedDepartmentId &&
				selectedDepartmentId !== "ALL" &&
				currentDept
			) {
				return `${currentDept.name} • ${currentFaculty?.code || "Faculty"}`;
			}
			return facName;
		}
		if (isFacultyAdmin) {
			const facName =
				currentUser?.facultyName || currentFaculty?.name || "Faculty";
			if (
				selectedDepartmentId &&
				selectedDepartmentId !== "ALL" &&
				currentDept
			) {
				return `${currentDept.name} Department`;
			}
			return `Entire ${facName}`;
		}
		if (isDeptAdmin) {
			const deptName = currentUser?.departmentName || "Department";
			if (selectedProgramId && selectedProgramId !== "ALL" && currentProgram) {
				return `${currentProgram.name} (${currentProgram.code})`;
			}
			return `${deptName} (All Programs)`;
		}
		return "Examination Timetable";
	}, [
		isSchoolAdmin,
		isFacultyAdmin,
		isDeptAdmin,
		currentFaculty,
		currentDept,
		currentProgram,
		selectedDepartmentId,
		selectedProgramId,
		currentUser,
	]);

	// ── Filter-aware exam events for export ──
	const filteredExamEventsForExport = useMemo(() => {
		if (activeTab === "timeline") {
			return cohortEventsInScope.filter((event) => {
				if (
					selectedProgramId &&
					selectedProgramId !== "ALL" &&
					event.program_id != null &&
					String(event.program_id) !== String(selectedProgramId)
				) {
					return false;
				}
				if (selectedLevel !== "ALL" && event.course_level !== selectedLevel) {
					return false;
				}
				return true;
			});
		}
		return adminMasterEvents;
	}, [
		activeTab,
		cohortEventsInScope,
		adminMasterEvents,
		selectedProgramId,
		selectedLevel,
	]);

	const exportTitle = `Examination Timetable – ${scopeTitle}`;
	const exportSubtitle = [
		activeSemester?.displayName || activeSemester?.name,
		selectedLevel !== "ALL" ? `Level ${selectedLevel}` : null,
		activeTab === "timeline" ? "Cohort Schedule" : "Master Schedule",
	]
		.filter(Boolean)
		.join(" • ");

	const handleExportPdf = useCallback(() => {
		const rows = buildExamExportRows(filteredExamEventsForExport);
		exportExamTimetablePdf({
			rows,
			title: exportTitle,
			subtitle: exportSubtitle,
		});
	}, [filteredExamEventsForExport, exportTitle, exportSubtitle]);

	const handleExportCsv = useCallback(() => {
		const rows = buildExamExportRows(filteredExamEventsForExport);
		exportExamTimetableCsv({
			rows,
			title: exportTitle,
			subtitle: exportSubtitle,
		});
	}, [filteredExamEventsForExport, exportTitle, exportSubtitle]);

	return (
		<div className="space-y-6">
			{/* Top Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div>
					<div className="flex items-center gap-2">
						<Text variant="h3" weight="bold" className="text-text-main">
							Exam Timetables
						</Text>
						{activeSemester && (
							<Badge variant="secondary" className="text-xs">
								{activeSemester.displayName || activeSemester.name}
							</Badge>
						)}
					</div>
					<Text variant="body-sm" color="muted">
						Comprehensive examination schedules with continuous duration
						timeline and clustered master agenda.
					</Text>
				</div>

				<div className="flex items-center justify-end gap-2 flex-wrap">
					{canOpenExamGenerator && (
						<Link to="/exams/generator">
							<Button
								variant="primary"
								size="sm"
								className="h-9 gap-1.5 text-xs"
							>
								Generate / inspect timetable
							</Button>
						</Link>
					)}
					{canViewOptimizedTimetable && (
						<Button
							variant="outline"
							size="sm"
							onClick={onManualRefresh}
							disabled={isRefetching}
							className="h-9 gap-1.5 text-xs cursor-pointer"
						>
							<RefreshCw
								size={13}
								className={isRefetching ? "animate-spin text-primary" : ""}
							/>
							<span>{isRefetching ? "Refreshing..." : "Refresh"}</span>
						</Button>
					)}
					{canViewOptimizedTimetable && (optimizedEvents.length > 0 || adminMasterEvents.length > 0) && (
						<TimetableDownloadMenu
							onExportPdf={handleExportPdf}
							onExportCsv={handleExportCsv}
							disabled={filteredExamEventsForExport.length === 0}
						/>
					)}
				</div>
			</div>

			{/* Initial Bootstrap Loading Preloader */}
			{isInitializing ? (
				<div className="space-y-4">
					<div className="h-16 rounded-2xl bg-surface border border-border animate-pulse" />
					<div className="h-80 rounded-2xl bg-surface border border-border flex flex-col items-center justify-center gap-3 text-text-muted text-sm">
						<Loader2 size={24} className="animate-spin text-primary" />
						<span>Loading examination schedules and academic context...</span>
					</div>
				</div>
			) : (
				<>
					{/* Semester Warning (if no active semester at all) */}
					{!activeSemester && (
						<div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center gap-3">
							<CalendarOff size={20} className="shrink-0 text-amber-500" />
							<div className="text-xs">
								<span className="font-bold">No active semester detected.</span>{" "}
								Please configure and activate a semester in the Academic Calendar
								page to enable examination management.
							</div>
						</div>
					)}

					{/* Context-aware Exam Period Banner Explainer */}
					{effectivePeriodLoading ? (
						<div className="h-16 rounded-2xl bg-surface border border-border flex items-center justify-center gap-2 text-xs text-text-muted">
							<Loader2 size={15} className="animate-spin text-primary" />
							<span>Checking examination period configuration...</span>
						</div>
					) : (
						<ExamPeriodBanner
							effectivePeriod={effectiveExamPeriod}
							currentUser={currentUser}
							onOpenSetSchoolExamPeriod={onOpenSetSchoolExamPeriod || (() => {})}
							onOpenSetFacultyExamPeriod={onOpenSetFacultyExamPeriod || (() => {})}
							hasPublishedTimetable={Boolean(
								optimizedEvents.length > 0 ||
								(optimizerDiagnostics && optimizerDiagnostics.scheduled != null && optimizerDiagnostics.scheduled > 0)
							)}
						/>
					)}

					{activeSemester && (
						<>
							{/* Diagnostics Banner */}
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-border bg-surface p-5">
								<div className="w-full flex flex-col justify-center items-center gap-3 text-sm text-text-muted">
									{entriesLoading && !optimizerDiagnostics ? (
										<div className="flex items-center gap-2">
											<Loader2 size={16} className="animate-spin text-primary" />
											<span>Loading examination schedule diagnostics...</span>
										</div>
									) : optimizerDiagnostics ? (
										`${optimizerDiagnostics.scheduled || 0} scheduled · ${optimizerDiagnostics.unscheduled?.length || 0} need attention`
									) : (
										<>
											<BadgeX size={20} />
											<p>No optimizer run has been published for this scope</p>
										</>
									)}
								</div>
							</div>

							{!!optimizerDiagnostics?.unscheduled?.length && (
								<div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
									<div className="mb-2 font-semibold text-amber-600">
										Courses needing attention
									</div>
									<ul className="space-y-1 text-xs text-text-muted">
										{optimizerDiagnostics.unscheduled.map((item) => (
											<li key={item.course_code}>
												<span className="font-medium">{item.course_code}:</span>{" "}
												{item.reason}
											</li>
										))}
									</ul>
								</div>
							)}

							{accessLoading && !canViewOptimizedTimetable ? (
								<div className="rounded-xl border border-border bg-surface p-10 flex flex-col items-center justify-center gap-3 text-sm text-text-muted">
									<Loader2 size={20} className="animate-spin text-primary" />
									<span>Verifying examination timetable access...</span>
								</div>
							) : !canViewOptimizedTimetable ? (
								<div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-text-muted">
									Exam timetable access is limited to the assigned exam officer or
									authorized scope administrator (department, faculty, or school
									admin).
								</div>
							) : (
						<>
							{/* View Mode Switcher: Master Schedule vs Cohort Timeline */}
							<div className="flex justify-center">
								<TabSwitcher<"master" | "timeline">
									tabs={[
										{
											id: "master",
											label: "Master Schedule",
											icon: CalendarDays,
											count: adminMasterEvents.length,
										},
										{
											id: "timeline",
											label: "Cohort Timeline",
											icon: LayoutGrid,
										},
									]}
									activeTab={activeTab}
									onChange={(tab) => setActiveTab(tab)}
								/>
							</div>

							{/* Tab 1: Master Schedule View (Date rows + clustered timeframes per week) */}
							{activeTab === "master" &&
								(entriesLoading ? (
									<div className="h-72 rounded-2xl bg-surface border border-border flex items-center justify-center text-text-muted text-xs animate-pulse">
										Loading examination timetable master schedule...
									</div>
								) : (
									<ExamMasterScheduleView
										events={adminMasterEvents}
										programs={adminPrograms}
										onSelectEvent={(evt) => setSelectedModalEvent(evt)}
										currentWeek={currentWeek}
										totalWeeks={totalWeeks}
										onPreviousWeek={onPreviousWeek}
										onNextWeek={onNextWeek}
										onResetToCurrentWeek={onResetToCurrentWeek}
										isCurrentWeekActive={isCurrentWeekActive}
										weekRangeLabel={weekRange.rangeLabel}
										weekDayDates={weekDayDates}
									/>
								))}

							{/* Tab 2: Cohort Timeline View (Continuous horizontal ruler + days as rows) */}
							{activeTab === "timeline" && (
								<div className="space-y-4">
									{/* Scope & Cohort Filters */}
									<ExamCohortFilterBar
										currentUser={currentUser}
										faculties={faculties}
										selectedFacultyId={selectedFacultyId}
										onSelectFaculty={onSelectFaculty}
										departments={departments}
										selectedDepartmentId={selectedDepartmentId}
										onSelectDepartment={onSelectDepartment}
										programs={programsInScope}
										selectedProgramId={selectedProgramId}
										onSelectProgram={onSelectProgram}
										selectedLevel={selectedLevel}
										onSelectLevel={onSelectLevel}
									/>

									{/* Week Banner for Timeline */}
									<div className="text-center py-2 space-y-1 bg-surface-raised/40 border border-border/60 rounded-2xl p-4">
										<div className="flex items-center justify-center gap-2 flex-wrap">
											<Text
												variant="h4"
												weight="bold"
												className="text-text-main"
											>
												{scopeTitle}: Week {currentWeek}
											</Text>
											{selectedLevel !== "ALL" && (
												<Badge variant="primary" className="text-xs py-0.5">
													{selectedLevel}L
												</Badge>
											)}
										</div>
										<div className="flex items-center justify-center gap-2 text-xs text-text-muted flex-wrap">
											<span className="font-medium">
												{weekRange.rangeLabel}
											</span>
											<span>•</span>
											<span>
												Week {currentWeek} of {totalWeeks}
											</span>
											{effectiveExamPeriod?.source &&
												effectiveExamPeriod.source !== "none" && (
													<>
														<span>•</span>
														<span className="text-primary font-semibold">
															{effectiveExamPeriod.source === "faculty"
																? "Faculty Schedule"
																: "School Schedule"}
														</span>
													</>
												)}
										</div>
									</div>

									{/* Timeline Grid */}
									{entriesLoading ? (
										<div className="h-72 rounded-2xl bg-surface border border-border flex items-center justify-center text-text-muted text-xs animate-pulse">
											Loading cohort timeline grid...
										</div>
									) : (
										<ExamCohortTimelineGrid
											events={cohortEventsInScope}
											weekDayDates={weekDayDates}
											selectedProgram={currentProgram}
											selectedProgramId={selectedProgramId}
											selectedLevel={selectedLevel}
											onSelectEvent={(evt) => setSelectedModalEvent(evt)}
											programs={programsInScope}
											onSelectProgram={onSelectProgram}
											currentWeek={currentWeek}
											totalWeeks={totalWeeks}
											onPreviousWeek={onPreviousWeek}
											onNextWeek={onNextWeek}
											onResetToCurrentWeek={onResetToCurrentWeek}
											isCurrentWeekActive={isCurrentWeekActive}
											weekRangeLabel={weekRange.rangeLabel}
										/>
									)}
								</div>
							)}
						</>
					)}
				</>
			)}
				</>
			)}

			{/* Detailed Event Inspection Modal */}
			<ExamEventDetailModal
				isOpen={Boolean(selectedModalEvent)}
				onClose={() => setSelectedModalEvent(null)}
				event={selectedModalEvent}
				canManage={canManageEvents || canOptimize}
				runId={selectedModalEvent?.run_id ?? optimizedRunId}
			/>
		</div>
	);
}
