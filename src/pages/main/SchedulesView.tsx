import { useState, useMemo, useCallback } from "react";
import { Link } from "@tanstack/react-router";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { TabSwitcher } from "@/components/ui/tabs";
import {
	Plus,
	LayoutGrid,
	List,
	Sparkles,
	ShieldCheck,
	Lock,
	Calendar,
	Loader2,
	CalendarCheck2,
	History,
	ArrowRight,
} from "lucide-react";
import type {
	TimetableEntry,
	LectureSession,
	Program,
	Semester,
	AcademicSession,
	Faculty,
	GenerationConflictReport,
} from "@/types";
import type { WeekRange, WeekDayInfo } from "@/utils/semesterWeeks";
import { TimetableAcademicGrid } from "@/components/schedules/TimetableAcademicGrid";
import { TimetableListView } from "@/components/schedules/TimetableListView";
import { TimetableTitle } from "@/components/schedules/TimetableTitle";
import { WeekNavigator } from "@/components/schedules/WeekNavigator";
import { SemesterNotConfiguredBanner } from "@/components/schedules/SemesterNotConfiguredBanner";
import { TimetableUnconfiguredPlaceholder } from "@/components/schedules/TimetableUnconfiguredPlaceholder";
import { TimetableDiagnosticsBanner } from "@/components/schedules/TimetableDiagnosticsBanner";
import { TimetableEmptyState } from "@/components/schedules/TimetableEmptyState";
import {
	DepartmentLoopBar,
	type DepartmentOption,
} from "@/components/schedules/generator/DepartmentLoopBar";
import { FacultySubFilterBar } from "@/components/schedules/generator/FacultySubFilterBar";
import { RunProgramLevelFilterBar } from "@/components/schedules/generator/RunProgramLevelFilterBar";
import { TimetableDownloadMenu } from "@/components/schedules/TimetableDownloadMenu";
import {
	buildLectureExportRows,
	exportLectureTimetableCsv,
	exportLectureTimetablePdf,
} from "@/utils/timetableExport";

interface SchedulesViewProps {
	entries: TimetableEntry[] | undefined;
	entriesLoading?: boolean;
	sessions: LectureSession[] | undefined;
	sessionsLoading?: boolean;
	isInitializing?: boolean;
	isRefetching?: boolean;
	// Scope Hierarchy
	faculties?: Faculty[];
	selectedFacultyId?: string;
	onSelectFaculty?: (facId: string) => void;
	departments?: DepartmentOption[];
	selectedDepartmentId: string | number;
	onSelectDepartment: (deptId: string | number) => void;
	departmentPrograms?: Program[];
	selectedProgramId: string | number;
	onSelectProgram: (programId: string | number) => void;
	selectedLevel: number;
	onSelectLevel: (level: number) => void;
	searchQuery?: string;
	onSearchChange?: (query: string) => void;
	// Week & Semester
	currentWeek: number;
	totalWeeks: number;
	onPreviousWeek: () => void;
	onNextWeek: () => void;
	onResetToCurrentWeek: () => void;
	isCurrentWeekActive: boolean;
	weekRange: WeekRange;
	weekDayDates: WeekDayInfo[];
	activeSemester?: Semester | null;
	currentAcademicSession?: AcademicSession | null;
	isSemesterConfigured?: boolean;
	hasPublishedTimetable?: boolean;
	isLecturesOver?: boolean;
	lecturePeriod?: {
		startDate: string;
		endDate: string;
		totalWeeks: number;
	};
	hasPublishedExamTimetable?: boolean;
	publishedDiagnostics?: {
		scheduled?: number;
		conflicts?: number;
	};
	// Conflicts & Diagnostics
	conflictReport?: GenerationConflictReport;
	// Action Handlers
	onManualRefresh: () => void;
	onOpenScheduleEntry: (
		defaultDay?: string,
		defaultSlot?: { start: string; end: string },
		defaultDate?: string,
		isSlotClick?: boolean,
	) => void;
	onOpenScheduleEvent?: () => void;
	onShiftSessionTrigger: (session: LectureSession) => void;
	onCancelSessionTrigger?: (session: LectureSession) => void;
	onOpenPermissions?: () => void;
	onOpenGenerator?: () => void;
	onOpenHistory?: () => void;
	canGenerate?: boolean;
	canConfigurePermissions?: boolean;
	// Scope Admin Levels
	isDeptAdmin?: boolean;
	isFacultyAdmin?: boolean;
	isSchoolAdmin?: boolean;
	isSuperuser?: boolean;
	scopeLabel?: { title: string; subtitle?: string; level: string };
}

export default function SchedulesView({
	entries,
	entriesLoading = false,
	sessions,
	sessionsLoading = false,
	isInitializing = false,
	faculties = [],
	selectedFacultyId = "",
	onSelectFaculty,
	departments = [],
	selectedDepartmentId,
	onSelectDepartment,
	departmentPrograms = [],
	selectedProgramId,
	onSelectProgram,
	selectedLevel,
	onSelectLevel,
	searchQuery = "",
	onSearchChange = () => {},
	currentWeek,
	totalWeeks,
	onPreviousWeek,
	onNextWeek,
	onResetToCurrentWeek,
	isCurrentWeekActive,
	weekRange,
	weekDayDates,
	activeSemester,
	currentAcademicSession,
	isSemesterConfigured = true,
	hasPublishedTimetable = false,
	isLecturesOver = false,
	lecturePeriod,
	hasPublishedExamTimetable = false,
	publishedDiagnostics,
	conflictReport,
	onOpenScheduleEntry,
	onOpenScheduleEvent,
	onShiftSessionTrigger,
	onCancelSessionTrigger,
	onOpenPermissions,
	canGenerate = false,
	canConfigurePermissions = false,
	isDeptAdmin = false,
	isSchoolAdmin = false,
	isSuperuser = false,
	scopeLabel,
}: SchedulesViewProps) {
	// Main view modes: List and Grid are the primary tabs
	const [activeTab, setActiveTab] = useState<"grid" | "list">("grid");
	const [showPreviousTimetable, setShowPreviousTimetable] = useState(false);

	const today = new Date();
	const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

	// Find active department and program display name
	const activeDept = useMemo(() => {
		return departments.find(
			(d) => String(d.id) === String(selectedDepartmentId),
		);
	}, [departments, selectedDepartmentId]);

	const activeProg = useMemo(() => {
		if (selectedProgramId === "ALL") return null;
		return departmentPrograms.find(
			(p) => String(p.id) === String(selectedProgramId),
		);
	}, [departmentPrograms, selectedProgramId]);

	const cohortDisplayName = activeProg
		? activeProg.name
		: activeDept
			? `Department of ${activeDept.name}`
			: "Department Timetable";

	// ── Filter-aware entries for export (mirrors TimetableAcademicGrid logic) ──
	const filteredEntriesForExport = useMemo(() => {
		if (!entries) return [];
		return entries.filter((entry) => {
			const isEvent = entry.entryType === "event" || entry.type === "event";

			// Level filter (events are visible to everyone)
			if (
				!isEvent &&
				selectedLevel &&
				entry.courseLevel &&
				entry.courseLevel !== selectedLevel
			) {
				return false;
			}

			// Program filter (events are visible to everyone)
			if (!isEvent && selectedProgramId && selectedProgramId !== "ALL") {
				if (
					entry.targetProgramId &&
					String(entry.targetProgramId) !== String(selectedProgramId)
				) {
					return false;
				}
			}

			// Search query filter
			if (searchQuery.trim()) {
				const q = searchQuery.toLowerCase();
				const matchCode = entry.courseCode?.toLowerCase().includes(q);
				const matchTitle = (entry.title || entry.courseTitle)
					?.toLowerCase()
					.includes(q);
				const matchVenue = entry.venueName?.toLowerCase().includes(q);
				const matchLecturer = entry.lecturerName?.toLowerCase().includes(q);
				if (!matchCode && !matchTitle && !matchVenue && !matchLecturer) {
					return false;
				}
			}

			return true;
		});
	}, [entries, selectedProgramId, selectedLevel, searchQuery]);

	const exportTitle = `Lecture Timetable – ${cohortDisplayName}`;
	const exportSubtitle = [
		selectedLevel ? `Level ${selectedLevel}` : null,
		weekRange.rangeLabel,
		activeSemester?.displayName || activeSemester?.name,
	]
		.filter(Boolean)
		.join(" • ");

	const handleExportPdf = useCallback(() => {
		const rows = buildLectureExportRows(filteredEntriesForExport);
		exportLectureTimetablePdf({ rows, title: exportTitle, subtitle: exportSubtitle });
	}, [filteredEntriesForExport, exportTitle, exportSubtitle]);

	const handleExportCsv = useCallback(() => {
		const rows = buildLectureExportRows(filteredEntriesForExport);
		exportLectureTimetableCsv({ rows, title: exportTitle, subtitle: exportSubtitle });
	}, [filteredEntriesForExport, exportTitle, exportSubtitle]);

	return (
		<div className="space-y-6">
			{/* Top Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div>
					<Text variant="h3" weight="bold" className="text-text-main">
						Lecture Timetables
					</Text>
					<Text variant="body-sm" color="muted">
						Weekly academic schedule per department, program and level with
						Conflict Detection & automated scheduling integration.
					</Text>
				</div>

				<div className="flex flex-wrap justify-end items-center gap-2">
					{canConfigurePermissions && onOpenPermissions && (
						<Button
							variant="outline"
							size="sm"
							onClick={onOpenPermissions}
							className="h-9 gap-1.5 text-xs cursor-pointer"
						>
							<ShieldCheck size={14} />
							<span>Scope Policy</span>
						</Button>
					)}

					{canGenerate && (
						isInitializing || !isSemesterConfigured ? (
							<Button
								variant="primary"
								size="sm"
								disabled
								className="h-9 gap-1.5 text-xs opacity-50 cursor-not-allowed shadow-none"
								title={
									!isInitializing && !isSemesterConfigured
										? "Semester not configured - timetable generation locked"
										: undefined
								}
							>
								<Sparkles size={14} />
								<span>Generate Timetable</span>
							</Button>
						) : (
							<Link to="/schedules/generator">
								<Button
									variant="primary"
									size="sm"
									className="h-9 gap-1.5 text-xs cursor-pointer shadow-sm"
								>
									<Sparkles size={14} />
									<span>Generate Timetable</span>
								</Button>
							</Link>
						)
					)}

					<Button
						variant={canGenerate ? "outline" : "primary"}
						size="sm"
						onClick={() => onOpenScheduleEntry()}
						disabled={isInitializing || !isSemesterConfigured}
						className={
							isInitializing || !isSemesterConfigured
								? "h-9 gap-1.5 text-xs opacity-50 cursor-not-allowed"
								: "h-9 gap-1.5 text-xs cursor-pointer"
						}
						title={
							!isInitializing && !isSemesterConfigured
								? "Semester not configured - lecture booking locked"
								: undefined
						}
					>
						<Plus size={15} />
						<span>Schedule Lecture</span>
					</Button>

					{onOpenScheduleEvent && (
						<Button
							variant="outline"
							size="sm"
							onClick={onOpenScheduleEvent}
							disabled={isInitializing || !isSemesterConfigured}
							className={
								isInitializing || !isSemesterConfigured
									? "h-9 gap-1.5 text-xs opacity-50 cursor-not-allowed"
									: "h-9 gap-1.5 text-xs border-purple-500/40 text-purple-300 hover:bg-purple-500/10 cursor-pointer"
							}
							title={
								!isInitializing && !isSemesterConfigured
									? "Semester not configured - event scheduling locked"
									: undefined
							}
						>
							<Calendar size={14} className="text-purple-400" />
							<span>Schedule Event</span>
						</Button>
					)}

					{hasPublishedTimetable && (entries?.length ?? 0) > 0 && (
						<TimetableDownloadMenu
							onExportPdf={handleExportPdf}
							onExportCsv={handleExportCsv}
							disabled={filteredEntriesForExport.length === 0}
						/>
					)}
				</div>
			</div>

			{/* Initial Bootstrap Loading Preloader */}
			{isInitializing ? (
				<div className="space-y-4">
					<div className="h-14 rounded-2xl bg-surface border border-border animate-pulse" />
					<div className="h-80 rounded-2xl bg-surface border border-border flex flex-col items-center justify-center gap-3 text-text-muted text-sm">
						<Loader2 size={24} className="animate-spin text-primary" />
						<span>Loading lecture schedules and academic context...</span>
					</div>
				</div>
			) : (
				<>
					{/* Semester configuration banner */}
					<SemesterNotConfiguredBanner
						isSchoolAdmin={isSchoolAdmin}
						currentAcademicSession={currentAcademicSession}
						activeSemester={activeSemester}
					/>

					{/* 1. School Admin / Superuser Faculty Sub-Filter */}
					{(isSchoolAdmin || isSuperuser) &&
						faculties.length > 1 &&
						onSelectFaculty && (
							<FacultySubFilterBar
								faculties={faculties}
								selectedFacultyId={selectedFacultyId}
								onSelectFaculty={onSelectFaculty}
								schoolName={scopeLabel?.title}
							/>
						)}

					{/* 2. Department Loop Navigation Bar */}
					{departments.length > 0 ? (
						<DepartmentLoopBar
							departments={departments}
							selectedDepartmentId={selectedDepartmentId}
							onSelectDepartment={onSelectDepartment}
							isDeptAdmin={isDeptAdmin}
							adminLevel={isDeptAdmin ? "department" : undefined}
						/>
					) : (
						<div className="p-6 text-center border border-dashed border-border rounded-2xl bg-surface-raised/30 space-y-2">
							<Lock size={22} className="mx-auto text-text-muted" />
							<div className="text-xs font-bold text-text-main">
								No Accessible Departments in Scope
							</div>
							<p className="text-[11px] text-text-muted max-w-md mx-auto">
								{isDeptAdmin
									? "You only have permission to view your assigned department."
									: "No departments matching your active scope filter were found."}
							</p>
						</div>
					)}

					{/* 3. Program, Level & Search Filter Bar (strictly individual degree program) */}
					{departments.length > 0 && (
						<RunProgramLevelFilterBar
							programs={departmentPrograms}
							selectedProgramId={selectedProgramId}
							onSelectProgram={onSelectProgram}
							selectedLevel={selectedLevel}
							onSelectLevel={onSelectLevel}
							searchQuery={searchQuery}
							onSearchChange={onSearchChange}
							allowAllPrograms={false}
						/>
					)}

					{!isSemesterConfigured ? (
						<TimetableUnconfiguredPlaceholder
							isSchoolAdmin={isSchoolAdmin}
							hasSession={Boolean(currentAcademicSession)}
							hasSemester={Boolean(activeSemester?.isActive)}
						/>
					) : (
						<>
							{/* Lectures Are Over Banner */}
							{isLecturesOver && (
								<div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
									<div className="flex items-start gap-3.5">
										<div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
											<CalendarCheck2 size={22} />
										</div>
										<div className="space-y-1">
											<Text variant="h4" weight="bold" className="text-text-main">
												Lectures Have Ended for This Semester
											</Text>
											<p className="text-xs text-text-muted leading-relaxed max-w-2xl">
												The allocated lecture period
												{lecturePeriod?.startDate && lecturePeriod?.endDate
													? ` (${lecturePeriod.startDate} to ${lecturePeriod.endDate}, ${lecturePeriod.totalWeeks} weeks)`
													: ""}
												{" "}has concluded. Published lecture timetables are only active during the lecture phase of the semester.
											</p>
										</div>
									</div>

									<div className="flex flex-wrap items-center gap-2 shrink-0">
										{hasPublishedTimetable && (
											<Button
												variant="outline"
												size="sm"
												onClick={() => setShowPreviousTimetable((prev) => !prev)}
												className="h-9 gap-1.5 text-xs cursor-pointer"
											>
												<History size={14} />
												<span>
													{showPreviousTimetable
														? "Hide Previous Timetable"
														: "View Previous Timetable"}
												</span>
											</Button>
										)}

										{hasPublishedExamTimetable && (
											<Link to="/exams">
												<Button
													variant="primary"
													size="sm"
													className="h-9 gap-1.5 text-xs cursor-pointer shadow-sm"
												>
													<span>View Exam Timetable</span>
													<ArrowRight size={14} />
												</Button>
											</Link>
										)}
									</div>
								</div>
							)}

							{(!isLecturesOver || showPreviousTimetable) && (
								<>
									{/* Diagnostics Banner matching ExamsView */}
									<TimetableDiagnosticsBanner
										hasPublishedTimetable={hasPublishedTimetable}
										isLoading={entriesLoading}
										scheduledCount={
											publishedDiagnostics?.scheduled ?? entries?.length ?? 0
										}
										attentionCount={
											publishedDiagnostics?.conflicts ??
											conflictReport?.hard_conflicts_total ??
											0
										}
										unscheduledItems={
											Array.isArray(conflictReport?.unscheduled)
												? conflictReport.unscheduled
												: undefined
										}
									/>

									{/* Bold Top-Center Timetable Title */}
									<TimetableTitle
										programName={cohortDisplayName}
										level={selectedLevel}
										weekNumber={currentWeek}
										totalWeeks={totalWeeks}
										dateRangeLabel={weekRange.rangeLabel}
										semesterName={activeSemester?.displayName || activeSemester?.name}
										isCurrentWeek={!isLecturesOver && isCurrentWeekActive}
									/>

									{entriesLoading && !hasPublishedTimetable ? (
										<div className="h-72 rounded-2xl bg-surface border border-border flex flex-col items-center justify-center gap-3 text-text-muted text-xs">
											<Loader2 size={22} className="animate-spin text-primary" />
											<span>Loading lecture timetable...</span>
										</div>
									) : !hasPublishedTimetable ? (
										<TimetableEmptyState
											currentWeek={currentWeek}
											weekRangeLabel={weekRange.rangeLabel}
											canGenerate={canGenerate}
											isSemesterConfigured={isSemesterConfigured}
											onOpenScheduleEntry={() => onOpenScheduleEntry()}
										/>
									) : (
						<>
							{/* Main Tabs: Grid View & List View */}
							<div className="flex justify-center">
								<TabSwitcher<"grid" | "list">
									tabs={[
										{
											id: "grid",
											label: "Grid View",
											icon: LayoutGrid,
											count: entries?.length,
										},
										{
											id: "list",
											label: "List View",
											icon: List,
											count: sessions?.length,
										},
									]}
									activeTab={activeTab}
									onChange={(tab) => setActiveTab(tab)}
								/>
							</div>

							{/* Content Rendering */}
							{activeTab === "grid" ? (
								entriesLoading ? (
									<div className="h-72 rounded-2xl bg-surface border border-border flex items-center justify-center text-text-muted text-xs animate-pulse">
										Loading timetable grid...
									</div>
								) : !entries || entries.length === 0 ? (
									<TimetableEmptyState
										currentWeek={currentWeek}
										weekRangeLabel={weekRange.rangeLabel}
										canGenerate={canGenerate}
										isSemesterConfigured={isSemesterConfigured}
										onOpenScheduleEntry={() => onOpenScheduleEntry()}
									/>
								) : (
									<TimetableAcademicGrid
										entries={entries || []}
										sessions={sessions || []}
										selectedDepartmentId={selectedDepartmentId}
										selectedProgramId={selectedProgramId}
										selectedLevel={selectedLevel}
										searchQuery={searchQuery}
										conflictReport={conflictReport}
										weekDayDates={weekDayDates}
										onShiftSessionTrigger={onShiftSessionTrigger}
										onCancelSessionTrigger={onCancelSessionTrigger}
										onOpenCreateEntry={(defaultDay, defaultSlot, defaultDate) =>
											onOpenScheduleEntry(
												defaultDay,
												defaultSlot
													? { start: defaultSlot.start, end: defaultSlot.end }
													: undefined,
												defaultDate,
												true,
											)
										}
									/>
								)
							) : sessionsLoading ? (
								<div className="h-72 rounded-2xl bg-surface border border-border flex items-center justify-center text-text-muted text-xs animate-pulse">
									Loading weekly lecture sessions...
								</div>
							) : !sessions || sessions.length === 0 ? (
								<TimetableEmptyState
									currentWeek={currentWeek}
									weekRangeLabel={weekRange.rangeLabel}
									canGenerate={canGenerate}
									isSemesterConfigured={isSemesterConfigured}
									onOpenScheduleEntry={() => onOpenScheduleEntry()}
								/>
							) : (
								<TimetableListView
									sessions={sessions || []}
									entries={entries || []}
									weekDayDates={weekDayDates}
									todayStr={todayStr}
									onShiftSessionTrigger={onShiftSessionTrigger}
									onCancelSessionTrigger={onCancelSessionTrigger}
								/>
							)}

							{/* Bottom Next/Previous Week Controls */}
							<WeekNavigator
								currentWeek={currentWeek}
								totalWeeks={totalWeeks}
								onPrevious={onPreviousWeek}
								onNext={onNextWeek}
								onResetToCurrent={onResetToCurrentWeek}
								isCurrentWeekActive={isCurrentWeekActive}
								dateRangeLabel={weekRange.rangeLabel}
							/>
						</>
					)}
								</>
							)}
				</>
			)}
				</>
			)}
		</div>
	);
}
