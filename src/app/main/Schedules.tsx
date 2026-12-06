import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	getTimetableEntries,
	getLectureSessions,
	getCoursesOptions,
	getVenuesOptions,
	createTimetableEntry,
	updateLectureSessionAPI,
	cancelLectureSessionAPI,
	type CreateScheduleEntryPayload,
} from "@/api/main/schedulesAPI";
import { getPrograms } from "@/api/main/programsAPI";
import { getSemesters, getAcademicSessions } from "@/api/main/semestersAPI";
import {
	getSchoolsList,
	getFacultiesList,
	getDepartmentsList,
} from "@/api/main/hierarchyAPI";
import {
	getGenerationPermissions,
	getGenerationRuns,
	getGenerationRunDetail,
} from "@/api/main/generationAPI";
import {
	getExamOptimizerAccess,
	getOptimizedExamTimetable,
} from "@/api/main/examOptimizerAPI";
import type {
	TimetableEntry,
	LectureSession,
	Course,
	Venue,
	Program,
	Semester,
	AcademicSession,
	School,
	Faculty,
	Department,
	TimetableGenerationRun,
} from "@/types";
import { useAuth } from "@/hooks/useAuth";
import {
	getWeekRange,
	getWeekDayDates,
	getSemesterWeekTimeline,
} from "@/utils/semesterWeeks";
import {
	filterFacultiesByScope,
	filterDepartmentsByScope,
	getAdminScopeLabel,
} from "@/lib/scopeUtils";
import type { DepartmentOption } from "@/components/schedules/generator/DepartmentLoopBar";
import SchedulesView from "@/pages/main/SchedulesView";
import ScheduleEntryModal from "@/components/modals/ScheduleEntryModal";
import { ScheduleEventModal } from "@/components/modals/ScheduleEventModal";
import SessionShiftModal from "@/components/modals/SessionShiftModal";
import ConflictFeedbackModal from "@/components/modals/ConflictFeedbackModal";
import { GenerateTimetableModal } from "@/components/schedules/GenerateTimetableModal";
import { GenerationReportModal } from "@/components/schedules/GenerationReportModal";
import { GenerationHistoryModal } from "@/components/schedules/GenerationHistoryModal";
import { GenerationPermissionsModal } from "@/components/schedules/GenerationPermissionsModal";
import {
	ApproveRecurringScheduleModal,
	type RecurringScheduleApprovalInfo,
} from "@/components/modals/ApproveRecurringScheduleModal";
import { approveDiscrepancyAPI } from "@/api/main/discrepanciesAPI";

export default function SchedulesContainer() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { user } = useAuth();

	// Scope and admin level determination
	const isSuperuser =
		user?.role === "admin" && user?.adminLevel === "university";
	const isSchoolAdmin = user?.role === "admin" && user?.adminLevel === "school";
	const isFacultyAdmin =
		user?.role === "admin" && user?.adminLevel === "faculty";
	const isDeptAdmin =
		user?.role === "admin" && user?.adminLevel === "department";
	const userSchoolId = user?.schoolId || (isSchoolAdmin ? user?.adminScopeId : undefined);

	// Modals state
	const [isScheduleEntryOpen, setIsScheduleEntryOpen] = useState(false);
	const [isScheduleEventOpen, setIsScheduleEventOpen] = useState(false);
	const [selectedSessionForShift, setSelectedSessionForShift] =
		useState<LectureSession | null>(null);

	// Timetable generation modal states
	const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
	const [isReportModalOpen, setIsReportModalOpen] = useState(false);
	const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
	const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
	const [activeGenerationRun, setActiveGenerationRun] =
		useState<TimetableGenerationRun | null>(null);

	// Defaults when clicking a slot in the grid
	const [scheduleEntryDefaults, setScheduleEntryDefaults] = useState<{
		day?: string;
		date?: string;
		startTime?: string;
		endTime?: string;
		isSlotClick?: boolean;
	}>({});

	// Recurring pattern immediate approval modal state
	const [isRecurringApprovalOpen, setIsRecurringApprovalOpen] = useState(false);
	const [pendingApprovalInfo, setPendingApprovalInfo] =
		useState<RecurringScheduleApprovalInfo | null>(null);
	const [lastSubmittedEntryDetails, setLastSubmittedEntryDetails] =
		useState<Record<string, any> | null>(null);
	const [isApprovingRecurring, setIsApprovingRecurring] = useState(false);

	// Conflict modal state
	const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
	const [conflictOutcome, setConflictOutcome] = useState<
		"ROUTE_APPROVAL" | "HARD_REJECT" | null
	>(null);
	const [conflictDetailMsg, setConflictDetailMsg] = useState("");
	const [conflictsList, setConflictsList] = useState<
		Array<{
			type: string;
			venueName?: string;
			date?: string;
			startTime?: string;
			endTime?: string;
			conflictingTitle?: string;
		}>
	>([]);

	// Base Data Queries
	const { data: programsData = [], isLoading: programsLoading } = useQuery<Program[]>({
		queryKey: ["programs", "list"],
		queryFn: () => getPrograms(),
	});

	const { data: academicSessionsData = [], isLoading: sessionsConfigLoading } = useQuery<AcademicSession[]>({
		queryKey: ["academic-sessions", "list", userSchoolId || "default"],
		queryFn: () => getAcademicSessions(userSchoolId ? { school: userSchoolId } : undefined),
	});

	const { data: semestersData = [], isLoading: semestersLoading } = useQuery<Semester[]>({
		queryKey: ["semesters", "list", userSchoolId || "default"],
		queryFn: () => getSemesters(userSchoolId ? { school: userSchoolId } : undefined),
	});

	const { data: venuesData = [] } = useQuery<Venue[]>({
		queryKey: ["venues", "list"],
		queryFn: getVenuesOptions,
	});

	// Hierarchy queries for generator and view scoping
	const { data: schoolsData = [] } = useQuery<School[]>({
		queryKey: ["schools", "list"],
		queryFn: getSchoolsList,
		enabled: isSuperuser || isSchoolAdmin,
	});

	const { data: facultiesData = [], isLoading: facultiesLoading } = useQuery<Faculty[]>({
		queryKey: ["faculties", "list"],
		queryFn: getFacultiesList,
		enabled: isSuperuser || isSchoolAdmin || isFacultyAdmin,
	});

	const { data: departmentsData = [], isLoading: departmentsLoading } = useQuery<Department[]>({
		queryKey: ["departments", "list"],
		queryFn: getDepartmentsList,
		enabled: isSuperuser || isSchoolAdmin || isFacultyAdmin || isDeptAdmin,
	});

	// Generation Scope Permissions Query
	const { data: scopePermission } = useQuery({
		queryKey: ["scheduling", "generationPermissions", userSchoolId || "default"],
		queryFn: () => getGenerationPermissions(userSchoolId),
		enabled: true,
	});

	const allowFacultyGen = scopePermission?.allowFacultyGeneration ?? false;
	const allowDeptGen = scopePermission?.allowDepartmentGeneration ?? false;

	const canGenerate =
		isSuperuser ||
		isSchoolAdmin ||
		(isFacultyAdmin && allowFacultyGen) ||
		(isDeptAdmin && allowDeptGen);

	const canConfigurePermissions = isSuperuser || isSchoolAdmin;

	// Identify active semester belonging to the active academic session
	const activeSemester = useMemo(() => {
		const activeInSchool = semestersData.find(
			(s) =>
				s.isActive &&
				(!userSchoolId || String(s.schoolId) === String(userSchoolId)),
		);
		if (activeInSchool) return activeInSchool;

		return semestersData.find((s) => s.isActive) || null;
	}, [semestersData, userSchoolId]);

	const { data: coursesData = [] } = useQuery<Course[]>({
		queryKey: ["courses", "list", activeSemester?.id],
		queryFn: () =>
			getCoursesOptions(
				activeSemester?.id ? { semester: activeSemester.id } : undefined,
			),
	});

	// Identify current active academic session set by school/system admin
	const currentAcademicSession = useMemo(() => {
		const byCurrentFlag = academicSessionsData.find((s) => s.isCurrent);
		if (byCurrentFlag) return byCurrentFlag;
		if (activeSemester?.sessionId) {
			const byActiveSemester = academicSessionsData.find(
				(s) => String(s.id) === String(activeSemester.sessionId),
			);
			if (byActiveSemester) return byActiveSemester;
		}
		return academicSessionsData[0] || null;
	}, [academicSessionsData, activeSemester]);

	const isSemesterConfigured = Boolean(
		currentAcademicSession && activeSemester?.isActive,
	);

	// Compute semester timeline relative to the active semester (never counting a full calendar year)
	const semesterTimeline = useMemo(() => {
		return getSemesterWeekTimeline(activeSemester);
	}, [activeSemester]);

	const totalWeeks = semesterTimeline.totalWeeks;
	const defaultCurrentWeek = semesterTimeline.currentWeek;
	const semesterStartDate = semesterTimeline.referenceStartDate;

	// Filter accessible faculties by scope
	const scopedFaculties = useMemo(() => {
		return filterFacultiesByScope(facultiesData, user, departmentsData);
	}, [facultiesData, user, departmentsData]);

	const [selectedFacultyId, setSelectedFacultyId] = useState<string>("");

	useEffect(() => {
		if (scopedFaculties.length > 0 && !selectedFacultyId) {
			setSelectedFacultyId(String(scopedFaculties[0].id));
		}
	}, [scopedFaculties, selectedFacultyId]);

	// Filter accessible departments by scope
	const scopedDepartments = useMemo(() => {
		return filterDepartmentsByScope(departmentsData, user, facultiesData);
	}, [departmentsData, user, facultiesData]);

	// Departments narrowed by selected faculty for school/system admins
	const departmentsInView = useMemo(() => {
		if ((isSchoolAdmin || isSuperuser) && selectedFacultyId) {
			return scopedDepartments.filter(
				(d) => String(d.facultyId) === String(selectedFacultyId),
			);
		}
		return scopedDepartments;
	}, [scopedDepartments, isSchoolAdmin, isSuperuser, selectedFacultyId]);

	// Department selection state
	const [selectedDepartmentId, setSelectedDepartmentId] = useState<
		string | number
	>("");

	// Keep selectedDepartmentId synchronized with accessible departments
	useEffect(() => {
		if (departmentsInView.length > 0) {
			const exists = departmentsInView.some(
				(d) => String(d.id) === String(selectedDepartmentId),
			);
			if (!exists || !selectedDepartmentId) {
				setSelectedDepartmentId(departmentsInView[0].id);
			}
		} else if (scopedDepartments.length > 0 && !selectedDepartmentId) {
			setSelectedDepartmentId(scopedDepartments[0].id);
		}
	}, [departmentsInView, scopedDepartments, selectedDepartmentId]);

	// Degree programs for the selected department
	const departmentPrograms = useMemo(() => {
		if (!selectedDepartmentId) return [];
		return programsData.filter(
			(p) => String(p.departmentId) === String(selectedDepartmentId),
		);
	}, [programsData, selectedDepartmentId]);

	// Program, Level, and Search State (Strictly degree program level - never "ALL")
	const [selectedProgramId, setSelectedProgramId] = useState<string | number>(
		"",
	);
	const [selectedLevel, setSelectedLevel] = useState<number>(100);
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [currentWeek, setCurrentWeek] = useState<number>(1);

	// Synchronize selectedProgramId with available department programs
	useEffect(() => {
		if (departmentPrograms.length > 0) {
			const exists = departmentPrograms.some(
				(p) => String(p.id) === String(selectedProgramId),
			);
			if (!exists || !selectedProgramId || selectedProgramId === "ALL") {
				setSelectedProgramId(departmentPrograms[0].id);
			}
		} else {
			setSelectedProgramId("");
		}
	}, [departmentPrograms, selectedProgramId]);

	// Active degree program object
	const activeProgram = useMemo(() => {
		return (
			departmentPrograms.find(
				(p) => String(p.id) === String(selectedProgramId),
			) || departmentPrograms[0]
		);
	}, [departmentPrograms, selectedProgramId]);

	// Ensure selectedLevel does not exceed active program's maxLevel
	useEffect(() => {
		const maxLvl = activeProgram?.maxLevel || 400;
		if (selectedLevel > maxLvl) {
			setSelectedLevel(100);
		}
	}, [activeProgram, selectedLevel]);

	// Sync currentWeek with defaultCurrentWeek when semester is detected
	useEffect(() => {
		if (defaultCurrentWeek) {
			setCurrentWeek(defaultCurrentWeek);
		}
	}, [defaultCurrentWeek]);

	// Week range and day dates calculation
	const weekRange = useMemo(() => {
		return getWeekRange(semesterStartDate, currentWeek);
	}, [semesterStartDate, currentWeek]);

	const weekDayDates = useMemo(() => {
		return getWeekDayDates(weekRange.startDate);
	}, [weekRange]);

	const isCurrentWeekActive = currentWeek === defaultCurrentWeek;

	// Scope label for current user role
	const scopeLabel = useMemo(() => {
		return getAdminScopeLabel(
			user,
			departmentsData,
			facultiesData,
			selectedFacultyId,
		);
	}, [user, departmentsData, facultiesData, selectedFacultyId]);

	// Active Generation Runs Query for live published conflict report cross-referencing
	const { data: generationRuns = [], isLoading: runsLoading } = useQuery<TimetableGenerationRun[]>({
		queryKey: ["scheduling", "runs", activeSemester?.id],
		queryFn: () => getGenerationRuns({ semester: activeSemester?.id }),
		enabled: Boolean(activeSemester?.id),
	});

	const publishedRunForScope = useMemo(() => {
		return generationRuns.find((r) => {
			if (!r.isPublished) return false;
			if (r.scopeType === "school") return true;
			if (r.scopeType === "faculty") {
				const dept = departmentsData.find(
					(d) => String(d.id) === String(selectedDepartmentId),
				);
				if (dept && String(dept.facultyId) === String(r.scopeId)) return true;
				if (selectedFacultyId && String(selectedFacultyId) === String(r.scopeId))
					return true;
				return false;
			}
			if (r.scopeType === "department") {
				return String(r.scopeId) === String(selectedDepartmentId);
			}
			return false;
		});
	}, [generationRuns, selectedDepartmentId, selectedFacultyId, departmentsData]);

	const publishedRunSummary = useMemo(() => {
		return publishedRunForScope || generationRuns.find((r) => r.isPublished);
	}, [publishedRunForScope, generationRuns]);

	// Query full detail of the published run so full conflictReport.details are available
	const { data: publishedRunDetail } = useQuery<TimetableGenerationRun>({
		queryKey: ["scheduling", "runDetail", publishedRunSummary?.id],
		queryFn: () => getGenerationRunDetail(publishedRunSummary!.id),
		enabled: Boolean(publishedRunSummary?.id),
	});

	const activeConflictReport =
		publishedRunDetail?.conflictReport || publishedRunSummary?.conflictReport;

	// Department options for DepartmentLoopBar
	const departmentOptions: DepartmentOption[] = useMemo(() => {
		return departmentsInView.map((d) => ({
			id: d.id,
			name: d.name,
			code: d.code,
		}));
	}, [departmentsInView]);

	// Timetable Entries Query (filtered by active semester, department, program, level, and entry_type="lecture")
	const {
		data: entriesData,
		isLoading: entriesLoading,
		isRefetching: entriesRefetching,
		refetch: refetchEntries,
	} = useQuery<TimetableEntry[]>({
		queryKey: [
			"scheduling",
			"entries",
			activeSemester?.id,
			selectedDepartmentId,
			selectedProgramId,
			selectedLevel,
		],
		queryFn: () =>
			getTimetableEntries({
				semester: activeSemester?.id,
				department: selectedDepartmentId || undefined,
				program:
					selectedProgramId && selectedProgramId !== "ALL"
						? selectedProgramId
						: undefined,
				level: selectedLevel || undefined,
				entry_type: "lecture,event",
			}),
		enabled: Boolean(activeSemester?.id),
	});

	// Lecture Sessions Query (filtered by week date range, active semester, department, program, level)
	const {
		data: sessionsData,
		isLoading: sessionsLoading,
		isRefetching: sessionsRefetching,
		refetch: refetchSessions,
	} = useQuery<LectureSession[]>({
		queryKey: [
			"scheduling",
			"sessions",
			activeSemester?.id,
			selectedDepartmentId,
			selectedProgramId,
			selectedLevel,
			currentWeek,
			weekRange.startStr,
			weekRange.endStr,
		],
		queryFn: () =>
			getLectureSessions({
				semester: activeSemester?.id,
				department: selectedDepartmentId || undefined,
				program:
					selectedProgramId && selectedProgramId !== "ALL"
						? selectedProgramId
						: undefined,
				level: selectedLevel || undefined,
				start_date: weekRange.startStr,
				end_date: weekRange.endStr,
				entry_type: "lecture,event",
			}),
		enabled: Boolean(activeSemester?.id),
	});

	const isBootstrapLoading =
		semestersLoading ||
		sessionsConfigLoading ||
		departmentsLoading ||
		facultiesLoading ||
		programsLoading;

	const isScopeResolving = departmentsInView.length > 0 && !selectedDepartmentId;
	const isRefetching = entriesRefetching || sessionsRefetching;

	// Check if an exam timetable is published when lectures have ended
	const examScopeType = isDeptAdmin
		? "department"
		: isFacultyAdmin
			? "faculty"
			: "school";
	const examScopeId = isDeptAdmin
		? (user?.adminScopeId || user?.departmentId || selectedDepartmentId)
		: isFacultyAdmin
			? (user?.adminScopeId || user?.facultyId || facultiesData[0]?.id)
			: (userSchoolId || activeSemester?.schoolId || facultiesData[0]?.schoolId || 1);

	const examAccessQuery = useQuery({
		queryKey: ["scheduling", "exam-optimizer-access", activeSemester?.id, examScopeType, examScopeId],
		queryFn: () => getExamOptimizerAccess(activeSemester!.id, examScopeType, examScopeId!),
		enabled: Boolean(
			semesterTimeline.isLecturesOver &&
			activeSemester?.id &&
			examScopeId &&
			user?.role === "admin",
		),
	});

	const optimizedExamQuery = useQuery({
		queryKey: ["scheduling", "exam-optimizer", activeSemester?.id, examScopeType, examScopeId],
		queryFn: () => getOptimizedExamTimetable(activeSemester!.id, examScopeType, examScopeId!),
		enabled: Boolean(
			semesterTimeline.isLecturesOver &&
			(isSchoolAdmin || isSuperuser || examAccessQuery.data?.can_view) &&
			activeSemester?.id &&
			examScopeId,
		),
	});

	const hasPublishedExamTimetable = Boolean(
		(optimizedExamQuery.data?.events?.length ?? 0) > 0 ||
		(optimizedExamQuery.data?.diagnostics?.scheduled ?? 0) > 0,
	);

	const hasPublishedTimetable = Boolean(
		publishedRunForScope || (entriesData && entriesData.length > 0),
	);

	const publishedDiagnostics = useMemo(() => {
		if (!hasPublishedTimetable) return undefined;
		const scheduled =
			publishedRunSummary?.generationMetrics?.occurrences_total ??
			activeConflictReport?.occurrences_scheduled ??
			publishedRunSummary?.assignmentsPayload?.length ??
			entriesData?.length ??
			0;
		const conflicts =
			publishedRunSummary?.hardConflictsCount ??
			activeConflictReport?.hard_conflicts_total ??
			0;
		return { scheduled, conflicts };
	}, [hasPublishedTimetable, publishedRunSummary, activeConflictReport, entriesData]);

	// Mutation: Create Timetable Entry
	const createEntryMutation = useMutation({
		mutationFn: (payload: CreateScheduleEntryPayload) =>
			createTimetableEntry(payload),
		onSuccess: (result, variables) => {
			if (result.outcome === "PROCEED") {
				setIsScheduleEntryOpen(false);
				setIsScheduleEventOpen(false);
				queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
				queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });

				if (variables.entry_type === "event") {
					toast.success(`Event "${variables.title || "Academic Event"}" scheduled successfully!`);
				} else if (variables.recurrence_rule) {
					const selCourse = coursesData.find(
						(c) => String(c.id) === String(variables.course),
					);
					const selVenue = venuesData.find(
						(v) => String(v.id) === String(variables.venue),
					);
					setPendingApprovalInfo({
						courseCode: selCourse?.code,
						courseTitle: selCourse?.title,
						venueName: selVenue?.name,
						venueCapacity: selVenue?.capacity,
						dayOfWeek:
							lastSubmittedEntryDetails?.day_of_week ||
							scheduleEntryDefaults.day,
						startTime: variables.start_time,
						endTime: variables.end_time,
						semesterName: activeSemester?.displayName || activeSemester?.name,
						lectureStartDate: activeSemester?.lectureStartDate,
						lectureEndDate: activeSemester?.lectureEndDate,
					});
					setIsRecurringApprovalOpen(true);
				} else {
					toast.success("Schedule entry created successfully!");
				}
			} else if (result.outcome === "ROUTE_APPROVAL") {
				setIsScheduleEntryOpen(false);
				setIsScheduleEventOpen(false);
				toast.info(
					result.message ||
						"Booking touches a venue outside your scope and has been routed to the Faculty Administrator for approval. You will receive a notification once reviewed.",
				);
				queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
				queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });
				queryClient.invalidateQueries({ queryKey: ["discrepancies"] });
				queryClient.invalidateQueries({ queryKey: ["notifications"] });
			} else if (result.outcome === "HARD_REJECT") {
				setConflictOutcome("HARD_REJECT");
				setConflictDetailMsg(result.detail);
				setConflictsList(
					result.conflicts.map((c) => ({
						type: c.type || "VENUE_CLASH",
						venueName: c.venue_name,
						date: c.date,
						startTime: c.start_time,
						endTime: c.end_time,
						conflictingTitle: c.conflicting_title,
					})),
				);
				setIsConflictModalOpen(true);
			}
		},
		onError: (error: Error) => {
			toast.error(error.message || "Failed to create schedule entry.");
		},
	});

	// Mutation: Shift / Reschedule a single session instance
	const shiftSessionMutation = useMutation({
		mutationFn: ({
			id,
			venue,
			date,
			startTime,
			endTime,
		}: {
			id: string;
			venue?: string;
			date?: string;
			startTime?: string;
			endTime?: string;
		}) =>
			updateLectureSessionAPI(id, {
				venue: venue ? Number(venue) : undefined,
				session_date: date,
				session_start_time: startTime,
				session_end_time: endTime,
				status: "shifted",
			}),
		onSuccess: () => {
			toast.success("Session shifted / rescheduled successfully.");
			setSelectedSessionForShift(null);
			queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });
			queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
		},
		onError: (error: Error) => {
			toast.error(error.message || "Failed to shift session.");
		},
	});

	// Mutation: Cancel a single session instance
	const cancelSessionMutation = useMutation({
		mutationFn: ({ id, reason }: { id: string | number; reason?: string }) =>
			cancelLectureSessionAPI(id, reason),
		onSuccess: () => {
			toast.success("Session cancelled successfully.");
			queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });
			queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
		},
		onError: (error: Error) => {
			toast.error(error.message || "Failed to cancel session.");
		},
	});

	// Navigation handlers
	const handlePreviousWeek = () => {
		setCurrentWeek((prev) => Math.max(1, prev - 1));
	};

	const handleNextWeek = () => {
		setCurrentWeek((prev) => Math.min(totalWeeks, prev + 1));
	};

	const handleResetToCurrentWeek = () => {
		setCurrentWeek(defaultCurrentWeek);
	};

	const handleManualRefresh = () => {
		refetchEntries();
		refetchSessions();
		queryClient.invalidateQueries({ queryKey: ["scheduling", "runs"] });
		queryClient.invalidateQueries({ queryKey: ["scheduling", "runDetail"] });
		toast.info("Refreshing schedule data...");
	};

	const handleOpenScheduleEntry = (
		defaultDay?: string,
		defaultSlot?: { start: string; end: string },
		defaultDate?: string,
		isSlotClick?: boolean,
	) => {
		if (defaultDate && defaultSlot) {
			const now = new Date();
			const todayDateStr = `${now.getFullYear()}-${String(
				now.getMonth() + 1,
			).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
			const currentTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
				now.getMinutes(),
			).padStart(2, "0")}:00`;
			if (
				defaultDate < todayDateStr ||
				(defaultDate === todayDateStr && defaultSlot.end <= currentTimeStr)
			) {
				toast.error("Cannot schedule a lecture in a past time slot.");
				return;
			}
		}

		setScheduleEntryDefaults({
			day: defaultDay,
			date: defaultDate,
			startTime: defaultSlot?.start,
			endTime: defaultSlot?.end,
			isSlotClick: isSlotClick ?? Boolean(defaultSlot),
		});
		setIsScheduleEntryOpen(true);
	};

	const handleCreateScheduleEntrySubmit = (data: Record<string, any>) => {
		setLastSubmittedEntryDetails(data);
		createEntryMutation.mutate({
			entry_type: (data.entry_type || data.entryType || "lecture") as
				"lecture" | "event",
			title: data.title as string | undefined,
			course: data.course || data.courseId,
			venue: (data.venue || data.venueId) as string,
			start_time: (data.start_time || data.startTime) as string,
			end_time: (data.end_time || data.endTime) as string,
			recurrence_rule: data.recurrence_rule || data.recurrenceRule,
			recurrence_start_date: data.recurrence_start_date || data.startDate,
			recurrence_end_date: data.recurrence_end_date || data.endDate,
			semester: (data.semester || data.semesterId || activeSemester?.id) as
				string | undefined,
			target_program: data.target_program || (selectedProgramId && selectedProgramId !== "ALL" ? String(selectedProgramId) : undefined),
			target_level: data.target_level !== undefined ? Number(data.target_level) : (selectedLevel ? Number(selectedLevel) : undefined),
		});
	};

	const handleApproveRecurring = async () => {
		setIsApprovingRecurring(true);
		try {
			if (pendingApprovalInfo?.discrepancyId) {
				await approveDiscrepancyAPI(pendingApprovalInfo.discrepancyId);
			}
			toast.success(
				"Recurring schedule approved and applied across the timetable!",
			);
			setIsRecurringApprovalOpen(false);
			setPendingApprovalInfo(null);
			queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
			queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });
			queryClient.invalidateQueries({ queryKey: ["discrepancies"] });
		} catch (err: any) {
			const msg =
				err?.response?.data?.detail ||
				err?.message ||
				"Failed to approve recurring schedule.";
			toast.error(msg);
		} finally {
			setIsApprovingRecurring(false);
		}
	};

	const handleShiftSessionSubmit = (data: {
		venueId: string;
		date?: string;
		startTime: string;
		endTime: string;
	}) => {
		if (!selectedSessionForShift) return;
		shiftSessionMutation.mutate({
			id: selectedSessionForShift.id,
			venue: data.venueId,
			date: data.date,
			startTime: data.startTime,
			endTime: data.endTime,
		});
	};

	const handleCancelSessionTrigger = (session: LectureSession) => {
		cancelSessionMutation.mutate({ id: session.id });
	};

	const handleGenerationCompleted = (run: TimetableGenerationRun) => {
		setActiveGenerationRun(run);
		setIsReportModalOpen(true);
	};

	const handlePublishSuccess = () => {
		queryClient.invalidateQueries({ queryKey: ["scheduling", "entries"] });
		queryClient.invalidateQueries({ queryKey: ["scheduling", "sessions"] });
		queryClient.invalidateQueries({ queryKey: ["scheduling", "runs"] });
		queryClient.invalidateQueries({ queryKey: ["scheduling", "runDetail"] });
		refetchEntries();
		refetchSessions();
	};

	const handleSelectHistoryRun = (run: TimetableGenerationRun) => {
		setIsHistoryModalOpen(false);
		navigate({
			to: "/schedules/generator/$runId",
			params: { runId: run.id },
		});
	};

	return (
		<>
			<SchedulesView
				entries={entriesData}
				entriesLoading={isBootstrapLoading || isScopeResolving || entriesLoading || runsLoading}
				sessions={sessionsData}
				sessionsLoading={isBootstrapLoading || isScopeResolving || sessionsLoading || runsLoading}
				isInitializing={isBootstrapLoading}
				hasPublishedTimetable={hasPublishedTimetable}
				isLecturesOver={semesterTimeline.isLecturesOver}
				lecturePeriod={{
					startDate: semesterTimeline.referenceStartDate,
					endDate: semesterTimeline.referenceEndDate,
					totalWeeks: semesterTimeline.totalWeeks,
				}}
				hasPublishedExamTimetable={hasPublishedExamTimetable}
				publishedDiagnostics={publishedDiagnostics}
				isRefetching={isRefetching}
				faculties={scopedFaculties}
				selectedFacultyId={selectedFacultyId}
				onSelectFaculty={setSelectedFacultyId}
				departments={departmentOptions}
				selectedDepartmentId={selectedDepartmentId}
				onSelectDepartment={setSelectedDepartmentId}
				departmentPrograms={departmentPrograms}
				selectedProgramId={selectedProgramId}
				onSelectProgram={setSelectedProgramId}
				selectedLevel={selectedLevel}
				onSelectLevel={setSelectedLevel}
				searchQuery={searchQuery}
				onSearchChange={setSearchQuery}
				currentWeek={currentWeek}
				totalWeeks={totalWeeks}
				onPreviousWeek={handlePreviousWeek}
				onNextWeek={handleNextWeek}
				onResetToCurrentWeek={handleResetToCurrentWeek}
				isCurrentWeekActive={isCurrentWeekActive}
				weekRange={weekRange}
				weekDayDates={weekDayDates}
				activeSemester={activeSemester}
				currentAcademicSession={currentAcademicSession}
				isSemesterConfigured={isSemesterConfigured}
				conflictReport={activeConflictReport}
				onManualRefresh={handleManualRefresh}
				onOpenScheduleEntry={handleOpenScheduleEntry}
				onOpenScheduleEvent={() => setIsScheduleEventOpen(true)}
				onShiftSessionTrigger={(s) => setSelectedSessionForShift(s)}
				onCancelSessionTrigger={handleCancelSessionTrigger}
				onOpenGenerator={() => setIsGenerateModalOpen(true)}
				onOpenHistory={() => setIsHistoryModalOpen(true)}
				onOpenPermissions={() => setIsPermissionsModalOpen(true)}
				canGenerate={canGenerate}
				canConfigurePermissions={canConfigurePermissions}
				isDeptAdmin={isDeptAdmin}
				isFacultyAdmin={isFacultyAdmin}
				isSchoolAdmin={isSchoolAdmin}
				isSuperuser={isSuperuser}
				scopeLabel={scopeLabel}
			/>

			<GenerateTimetableModal
				isOpen={isGenerateModalOpen}
				onClose={() => setIsGenerateModalOpen(false)}
				onGenerationComplete={handleGenerationCompleted}
				semesters={semestersData}
				activeSemester={activeSemester || undefined}
				schools={schoolsData}
				faculties={facultiesData}
				departments={departmentsData}
				allowFacultyGeneration={allowFacultyGen}
				allowDepartmentGeneration={allowDeptGen}
			/>

			<GenerationReportModal
				isOpen={isReportModalOpen}
				onClose={() => setIsReportModalOpen(false)}
				run={activeGenerationRun}
				onPublishSuccess={handlePublishSuccess}
			/>

			<GenerationHistoryModal
				isOpen={isHistoryModalOpen}
				onClose={() => setIsHistoryModalOpen(false)}
				semesterId={activeSemester?.id}
				onSelectRun={handleSelectHistoryRun}
			/>

			<GenerationPermissionsModal
				isOpen={isPermissionsModalOpen}
				onClose={() => setIsPermissionsModalOpen(false)}
				schoolId={userSchoolId || activeSemester?.schoolId}
			/>

			<ScheduleEntryModal
				isOpen={isScheduleEntryOpen}
				onClose={() => setIsScheduleEntryOpen(false)}
				onSubmit={handleCreateScheduleEntrySubmit}
				courses={coursesData}
				venues={venuesData}
				activeSemester={activeSemester}
				defaultDay={scheduleEntryDefaults.day}
				defaultDate={scheduleEntryDefaults.date}
				defaultStartTime={scheduleEntryDefaults.startTime}
				defaultEndTime={scheduleEntryDefaults.endTime}
				isSlotClick={scheduleEntryDefaults.isSlotClick}
				userDepartmentId={selectedDepartmentId}
				userFacultyId={selectedFacultyId}
				userSchoolId={userSchoolId || activeSemester?.schoolId}
				programId={selectedProgramId}
				programName={activeProgram?.name}
				level={selectedLevel}
				isPending={createEntryMutation.isPending}
			/>

			<ScheduleEventModal
				isOpen={isScheduleEventOpen}
				onClose={() => setIsScheduleEventOpen(false)}
				onSubmit={(payload) => createEntryMutation.mutate(payload)}
				isPending={createEntryMutation.isPending}
				venues={venuesData}
				programs={programsData}
				departments={departmentsData}
				faculties={facultiesData}
				defaultDepartmentId={selectedDepartmentId}
				activeSemesterId={activeSemester?.id}
				user={user}
			/>

			<ApproveRecurringScheduleModal
				isOpen={isRecurringApprovalOpen}
				onClose={() => {
					setIsRecurringApprovalOpen(false);
					setPendingApprovalInfo(null);
				}}
				onApprove={handleApproveRecurring}
				info={pendingApprovalInfo}
				isPending={isApprovingRecurring}
			/>

			<SessionShiftModal
				isOpen={Boolean(selectedSessionForShift)}
				onClose={() => setSelectedSessionForShift(null)}
				onSubmit={handleShiftSessionSubmit}
				session={selectedSessionForShift}
				venues={venuesData}
			/>

			{conflictOutcome && (
				<ConflictFeedbackModal
					isOpen={isConflictModalOpen}
					onClose={() => setIsConflictModalOpen(false)}
					outcomeType={conflictOutcome}
					detailMessage={conflictDetailMsg}
					conflicts={conflictsList}
				/>
			)}
		</>
	);
}
