import { useState, useMemo, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TabSwitcher } from "@/components/ui/tabs";
import {
	TableToolbar,
	type ToolbarFilter,
} from "@/components/ui/table-toolbar";
import { DataTable } from "@/components/ui/data-table";
import { CourseExamSettingsTable } from "@/components/courses/CourseExamSettingsTable";
import {
	Plus,
	Share2,
	BookOpen,
	ShieldCheck,
	Edit2,
	CheckCircle,
	XCircle,
	RefreshCw,
	Trash2,
	Lock,
	SlidersHorizontal,
	Undo2,
} from "lucide-react";
import type {
	Course,
	CourseAccessGrant,
	Faculty,
	Department,
	Program,
	Semester,
} from "@/types";
import { useAuth } from "@/hooks/useAuth";

interface CoursesViewProps {
	courses: Course[];
	totalCount?: number;
	grants: CourseAccessGrant[];
	faculties?: Faculty[];
	departments?: Department[];
	programs?: Program[];
	semesters?: Semester[];
	isLoading?: boolean;
	isRefetching?: boolean;
	onRefresh?: () => void;
	onNeedMoreCourses?: (neededIndex: number) => void;
	onOpenCreateCourse: () => void;
	onOpenOfferGrant: () => void;
	onOpenRequestGrant: () => void;
	onEditCourse: (course: Course) => void;
	onDeleteCourse?: (id: string) => void;
	onApproveGrant: (id: string) => void;
	onRejectGrant: (id: string) => void;
	onCancelGrantForCourse?: (course: Course) => void;
	onCancelGrantRecord?: (grant: CourseAccessGrant) => void;
	isExamOfficer?: boolean;
	canAccessExamTab?: boolean;
	hasScopeExamOfficer?: boolean;
	onEditExamSettings?: (course: Course) => void;
}

export default function CoursesView({
	courses,
	totalCount,
	grants,
	faculties = [],
	departments = [],
	programs = [],
	semesters = [],
	isLoading = false,
	isRefetching = false,
	onRefresh,
	onNeedMoreCourses,
	onOpenCreateCourse,
	onOpenOfferGrant,
	onOpenRequestGrant,
	onEditCourse,
	onDeleteCourse,
	onApproveGrant,
	onRejectGrant,
	onCancelGrantForCourse,
	onCancelGrantRecord,
	isExamOfficer: propIsExamOfficer,
	canAccessExamTab: propCanAccessExamTab,
	hasScopeExamOfficer: propHasScopeExamOfficer,
	onEditExamSettings,
}: CoursesViewProps) {
	const { user: currentUser } = useAuth();
	const adminLevel = currentUser?.adminLevel;
	const isSuperuser =
		currentUser?.role === "admin" &&
		(!adminLevel || adminLevel === "university");
	const isUniversityAdmin = isSuperuser;
	const isSchoolAdmin =
		currentUser?.role === "admin" && adminLevel === "school";
	const isFacultyAdmin =
		currentUser?.role === "admin" && adminLevel === "faculty";
	const isDeptAdmin =
		currentUser?.role === "admin" && adminLevel === "department";

	const isExamOfficer =
		propIsExamOfficer !== undefined
			? propIsExamOfficer
			: Boolean(currentUser?.isExamOfficer);

	const hasScopeExamOfficer =
		propHasScopeExamOfficer !== undefined
			? propHasScopeExamOfficer
			: Boolean(currentUser?.hasScopeExamOfficer);

	// canAccessExamTab is true if exam officer, OR if scope admin has no exam officer assigned
	const canAccessExamTab =
		propCanAccessExamTab !== undefined
			? propCanAccessExamTab
			: isExamOfficer || (!hasScopeExamOfficer && !isUniversityAdmin);

	// Active semester
	const activeSemester = useMemo(() => {
		return semesters?.find((s) => s.isActive) || null;
	}, [semesters]);

	// Exam settings courses: prioritize courses matching active semester, but fallback to all courses
	// if active semester has no courses so exam configuration remains accessible
	const examSettingsCourses = useMemo(() => {
		if (!activeSemester) return courses;
		const activeSemId = String(activeSemester.id);
		const activeSemCode = (activeSemester.name || "").toLowerCase().trim();
		const activeSemDisplay = (
			activeSemester.displayName || ""
		).toLowerCase().trim();

		const matching = courses.filter((c) => {
			const cSemId = c.semesterId ? String(c.semesterId) : "";
			const cCode = (c.semesterCode || "").toLowerCase().trim();
			const cName = (c.semesterName || "").toLowerCase().trim();

			return (
				cSemId === activeSemId ||
				(Boolean(activeSemCode) &&
					(cCode === activeSemCode || cName.includes(activeSemCode))) ||
				(Boolean(activeSemDisplay) && cName.includes(activeSemDisplay))
			);
		});

		return matching.length > 0 ? matching : courses;
	}, [courses, activeSemester]);

	// Tab configurations per role and scope
	const visibleTabs = useMemo(() => {
		const catalogCount = totalCount !== undefined ? totalCount : courses.length;
		if (isExamOfficer) {
			return [
				{
					id: "exam_settings",
					label: "Exam Configurations",
					icon: SlidersHorizontal,
					count: examSettingsCourses.length,
				},
			];
		}

		const tabs = [
			{
				id: "catalog",
				label: "Course Catalog",
				icon: BookOpen,
				count: catalogCount,
			},
		];

		if (canAccessExamTab) {
			tabs.push({
				id: "exam_settings",
				label: "Exam Settings",
				icon: SlidersHorizontal,
				count: examSettingsCourses.length,
			});
		}

		if (!isUniversityAdmin && !isSchoolAdmin) {
			tabs.push({
				id: "grants",
				label: "Access Grants Queue",
				icon: Share2,
				count: grants.length,
			});
		}

		return tabs;
	}, [
		isExamOfficer,
		canAccessExamTab,
		isUniversityAdmin,
		isSchoolAdmin,
		courses.length,
		totalCount,
		examSettingsCourses.length,
		grants.length,
	]);

	const [activeTab, setActiveTab] = useState<
		"catalog" | "grants" | "exam_settings"
	>(isExamOfficer ? "exam_settings" : "catalog");
	const [searchQuery, setSearchQuery] = useState("");
	const [levelFilter, setLevelFilter] = useState("");
	const [scopeFilter, setScopeFilter] = useState("");
	const [facultyFilter, setFacultyFilter] = useState("");
	const [departmentFilter, setDepartmentFilter] = useState("");
	const [semesterFilter, setSemesterFilter] = useState("");
	const [programFilter, setProgramFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [currentPage, setCurrentPage] = useState(1);

	// Programs scoped according to current user admin role
	const scopedPrograms = useMemo(() => {
		if (isDeptAdmin) {
			const myDeptId = String(
				currentUser?.adminScopeId || currentUser?.departmentId || "",
			);
			if (myDeptId) {
				const filtered = programs.filter(
					(p) => String(p.departmentId) === myDeptId,
				);
				if (filtered.length > 0) return filtered;
			}
		}
		if (isFacultyAdmin) {
			const myFacId = String(currentUser?.adminScopeId || "");
			if (myFacId) {
				const filtered = programs.filter(
					(p) =>
						String(p.facultyId) === myFacId ||
						departments.find((d) => d.id === String(p.departmentId))
							?.facultyId === myFacId,
				);
				if (filtered.length > 0) return filtered;
			}
		}
		return programs;
	}, [programs, isDeptAdmin, isFacultyAdmin, currentUser, departments]);

	// Available Levels dynamically computed from selected program or department scope max_level
	const availableLevels = useMemo(() => {
		let maxLevel = 500;

		if (programFilter && programFilter !== "general") {
			const selectedProg =
				scopedPrograms.find((p) => String(p.id) === String(programFilter)) ||
				programs.find((p) => String(p.id) === String(programFilter));
			if (selectedProg && selectedProg.maxLevel) {
				maxLevel = selectedProg.maxLevel;
			}
		} else if (isDeptAdmin && scopedPrograms.length > 0) {
			const progMax = Math.max(
				...scopedPrograms.map((p) => p.maxLevel || 400),
			);
			maxLevel = progMax > 0 ? progMax : 400;
		} else if (scopedPrograms.length > 0) {
			const progMax = Math.max(
				...scopedPrograms.map((p) => p.maxLevel || 400),
			);
			maxLevel = progMax > 0 ? progMax : 500;
		}

		// Ensure maxLevel accounts for actual courses if no program filter is set
		const courseLevels = courses
			.map((c) => Number(c.level))
			.filter((l) => !isNaN(l) && l > 0);
		if (courseLevels.length > 0 && !programFilter && !isDeptAdmin) {
			maxLevel = Math.max(maxLevel, ...courseLevels);
		}

		const levels: number[] = [];
		for (let lvl = 100; lvl <= maxLevel; lvl += 100) {
			levels.push(lvl);
		}
		return levels;
	}, [programFilter, scopedPrograms, programs, isDeptAdmin, courses]);

	// Auto-reset levelFilter if it exceeds available levels
	useEffect(() => {
		if (levelFilter && !availableLevels.includes(Number(levelFilter))) {
			setLevelFilter("");
		}
	}, [availableLevels, levelFilter]);

	// Filter catalog
	const filteredCourses = useMemo(() => {
		return courses.filter((c) => {
			const q = searchQuery.toLowerCase();
			const matchesSearch =
				!q ||
				c.code.toLowerCase().includes(q) ||
				c.title.toLowerCase().includes(q) ||
				(c.departmentName && c.departmentName.toLowerCase().includes(q)) ||
				(c.facultyName && c.facultyName.toLowerCase().includes(q)) ||
				(c.schoolName && c.schoolName.toLowerCase().includes(q));

			const matchesLevel =
				!levelFilter || Number(c.level) === Number(levelFilter);
			const matchesScope = !scopeFilter || c.owningLevel === scopeFilter;

			let matchesSemester = true;
			if (semesterFilter) {
				const selectedSem = semesters?.find(
					(s) => String(s.id) === String(semesterFilter),
				);
				if (selectedSem) {
					const selCode = (selectedSem.name || "").toLowerCase().trim();
					const selDisplay = (
						selectedSem.displayName || ""
					).toLowerCase().trim();
					const cCode = (c.semesterCode || "").toLowerCase().trim();
					const cName = (c.semesterName || "").toLowerCase().trim();

					matchesSemester =
						String(c.semesterId) === String(semesterFilter) ||
						(Boolean(selCode) &&
							(cCode === selCode || cName.includes(selCode))) ||
						(Boolean(selDisplay) && cName.includes(selDisplay));
				} else {
					matchesSemester = String(c.semesterId) === String(semesterFilter);
				}
			}

			let matchesProgram = true;
			if (programFilter) {
				if (programFilter === "general") {
					matchesProgram =
						c.programScope === "general" ||
						(c.owningLevel as string) === "general" ||
						c.owningLevel === "faculty" ||
						c.owningLevel === "school";
				} else {
					const progIdNum = Number(programFilter);
					if (c.applicableProgramIds && c.applicableProgramIds.length > 0) {
						matchesProgram = c.applicableProgramIds.includes(progIdNum);
					} else {
						const selectedProg =
							scopedPrograms.find(
								(p) => String(p.id) === String(programFilter),
							) ||
							programs.find((p) => String(p.id) === String(programFilter));
						if (c.targetProgramId) {
							matchesProgram =
								String(c.targetProgramId) === String(programFilter);
						} else if (c.programScope === "all" || !c.programScope) {
							matchesProgram =
								!c.owningDepartment ||
								!selectedProg?.departmentId ||
								String(c.owningDepartment) ===
									String(selectedProg.departmentId);
						} else if (c.programScope === "general") {
							matchesProgram = true;
						} else {
							matchesProgram =
								String(c.targetProgramId) === String(programFilter);
						}
					}
				}
			}

			const matchesFaculty =
				!facultyFilter ||
				String(c.owningFaculty) === facultyFilter ||
				c.facultyName === facultyFilter ||
				faculties.find((f) => f.id === facultyFilter)?.name === c.facultyName ||
				departments.find((d) => d.id === String(c.owningDepartment))
					?.facultyId === facultyFilter;

			const matchesDepartment =
				!departmentFilter ||
				String(c.owningDepartment) === departmentFilter ||
				c.departmentName === departmentFilter ||
				departments.find((d) => d.id === departmentFilter)?.name ===
					c.departmentName;

			return (
				matchesSearch &&
				matchesLevel &&
				matchesScope &&
				matchesSemester &&
				matchesProgram &&
				matchesFaculty &&
				matchesDepartment
			);
		});
	}, [
		courses,
		searchQuery,
		levelFilter,
		scopeFilter,
		semesterFilter,
		programFilter,
		facultyFilter,
		departmentFilter,
		faculties,
		departments,
		scopedPrograms,
		programs,
		semesters,
	]);

	// Filter grants
	const filteredGrants = useMemo(() => {
		return grants.filter((g) => {
			const q = searchQuery.toLowerCase();
			const matchesSearch =
				!q ||
				g.courseCode.toLowerCase().includes(q) ||
				g.courseTitle.toLowerCase().includes(q) ||
				g.requestedBy.toLowerCase().includes(q);

			const matchesStatus = !statusFilter || g.status === statusFilter;

			return matchesSearch && matchesStatus;
		});
	}, [grants, searchQuery, statusFilter]);

	// Check if current user is originating owner of a course
	const canManageCourse = (c: Course) => {
		if (isUniversityAdmin) return false; // System level: view all, edit none, delete none

		if (isSchoolAdmin) {
			return (
				c.owningLevel === "school" &&
				(String(c.owningSchool) === String(currentUser?.adminScopeId) ||
					c.schoolName === currentUser?.adminScopeName)
			);
		}

		if (isFacultyAdmin) {
			return (
				c.owningLevel === "faculty" &&
				(String(c.owningFaculty) === String(currentUser?.adminScopeId) ||
					c.facultyName === currentUser?.adminScopeName)
			);
		}

		if (isDeptAdmin) {
			const myDeptId = currentUser?.adminScopeId || currentUser?.departmentId;
			return (
				c.owningLevel === "department" &&
				(String(c.owningDepartment) === String(myDeptId) ||
					c.departmentName === currentUser?.departmentName ||
					c.departmentName === currentUser?.adminScopeName)
			);
		}

		return false;
	};

	const toolbarFilters = useMemo(() => {
		const list: ToolbarFilter[] = [
			{
				id: "level",
				label: "Level",
				value: levelFilter,
				onChange: setLevelFilter,
				options: availableLevels.map((lvl) => ({
					label: `${lvl} Level`,
					value: String(lvl),
				})),
			},
		];

		if (semesters.length > 0) {
			list.unshift({
				id: "semester",
				label: "Semester",
				value: semesterFilter,
				onChange: setSemesterFilter,
				options: semesters.map((s) => ({
					label: `${s.displayName || (s.name === "first" ? "First Semester" : "Second Semester")}${s.isActive ? " (Active)" : ""}`,
					value: s.id,
				})),
			});
		}

		if (scopedPrograms.length > 0) {
			list.push({
				id: "program",
				label: "Program",
				value: programFilter,
				onChange: setProgramFilter,
				options: [
					{ label: "General Courses Only", value: "general" },
					...scopedPrograms.map((p) => ({
						label: `${p.code} - ${p.name}`,
						value: p.id,
					})),
				],
			});
		}

		if (isUniversityAdmin) {
			list.push({
				id: "scope",
				label: "Owning Scope",
				value: scopeFilter,
				onChange: setScopeFilter,
				options: [
					{ label: "Department", value: "department" },
					{ label: "Faculty", value: "faculty" },
					{ label: "School", value: "school" },
					{ label: "General", value: "general" },
				],
			});
		}

		if ((isUniversityAdmin || isSchoolAdmin) && faculties.length > 0) {
			list.push({
				id: "faculty",
				label: "Faculty",
				value: facultyFilter,
				onChange: setFacultyFilter,
				options: faculties.map((f) => ({
					label: `${f.code} - ${f.name}`,
					value: f.id,
				})),
			});
		}

		if (
			(isUniversityAdmin || isSchoolAdmin || isFacultyAdmin) &&
			departments.length > 0
		) {
			let deptOptions = departments;
			if (isFacultyAdmin && currentUser?.adminScopeId) {
				const scopedDepts = departments.filter(
					(d) =>
						String(d.facultyId) === String(currentUser.adminScopeId) ||
						d.facultyName === currentUser.adminScopeName,
				);
				if (scopedDepts.length > 0) deptOptions = scopedDepts;
			}
			list.push({
				id: "department",
				label: "Department",
				value: departmentFilter,
				onChange: setDepartmentFilter,
				options: deptOptions.map((d) => ({
					label: `${d.code} - ${d.name}`,
					value: d.id,
				})),
			});
		}

		return list;
	}, [
		isUniversityAdmin,
		isSchoolAdmin,
		isFacultyAdmin,
		levelFilter,
		scopeFilter,
		semesterFilter,
		programFilter,
		facultyFilter,
		departmentFilter,
		semesters,
		programs,
		scopedPrograms,
		availableLevels,
		faculties,
		departments,
		currentUser,
	]);

	return (
		<div className="space-y-6">
			{/* Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div>
					<div className="flex-col sm:mb-2 sm:flex items-left gap-2">
						<Text variant="h3" weight="bold" className="text-text-main">
							{isExamOfficer
								? "Course Catalog & Exam Configurations"
								: "Courses & Access Sharing"}
						</Text>
					</div>
					<Text variant="body-sm" color="muted">
						{isExamOfficer
							? "Manage curriculum catalog, course sharing, and configure examination modes & duration windows for courses in your scope."
							: isUniversityAdmin
								? "Read-only course catalog and institutional curriculum overview."
								: isSchoolAdmin
									? "Manage school-level core courses and view academic catalog across all departments."
									: isFacultyAdmin
										? "Manage faculty courses, review cross-department access grants, and view departmental offerings."
										: "Manage departmental courses, offer access grants, and request cross-department offerings."}
					</Text>
				</div>

				{/* Action Button Controls */}
				<div className="flex flex-wrap items-center justify-end gap-2">
					{onRefresh && (
						<Button
							variant="ghost"
							size="sm"
							onClick={onRefresh}
							disabled={isRefetching}
							title="Refresh Course & Grant Registry"
							className="px-2 sm:rounded-full cursor-pointer text-text-muted hover:text-primary"
						>
							<p className="sm:hidden">Refresh</p>
							<RefreshCw
								size={15}
								className={isRefetching ? "animate-spin text-primary" : ""}
							/>
						</Button>
					)}

					{/* Access Grants Buttons: Available to Faculty & Department Admins (not Exam Officers) */}
					{!isExamOfficer && (isFacultyAdmin || isDeptAdmin) && (
						<>
							<Button
								variant="outline"
								size="sm"
								onClick={onOpenOfferGrant}
								className="cursor-pointer"
							>
								<Share2 size={16} className="mr-1" /> Offer Grant
							</Button>
							<Button
								variant="outline"
								size="sm"
								onClick={onOpenRequestGrant}
								className="cursor-pointer"
							>
								<ShieldCheck size={16} className="mr-1" /> Request Access
							</Button>
						</>
					)}

					{/* Create Course Button: Available to School, Faculty & Department Admins (not Exam Officers) */}
					{!isExamOfficer && !isUniversityAdmin && (
						<Button
							variant="primary"
							size="sm"
							onClick={onOpenCreateCourse}
							className="cursor-pointer"
						>
							<Plus size={16} className="mr-1" /> Create Course
						</Button>
					)}
				</div>
			</div>

			{/* Tabs Switcher */}
			<TabSwitcher
				tabs={visibleTabs}
				activeTab={activeTab}
				onChange={(tab) => {
					setActiveTab(tab as typeof activeTab);
					setCurrentPage(1);
				}}
			/>

			{/* Catalog View */}
			{activeTab === "catalog" && (
				<div className="space-y-4">
					{/* Enhanced Search & Toolbar Filters */}
					<TableToolbar
						searchQuery={searchQuery}
						onSearchChange={setSearchQuery}
						searchPlaceholder="Search course code, title, department, or faculty..."
						totalCount={courses.length}
						filteredCount={filteredCourses.length}
						filters={toolbarFilters}
						onResetFilters={() => {
							setSearchQuery("");
							setLevelFilter("");
							setSemesterFilter("");
							setProgramFilter("");
							setScopeFilter("");
							setFacultyFilter("");
							setDepartmentFilter("");
						}}
					/>

					{isLoading ? (
						<Card className="p-4 space-y-3">
							{[1, 2, 3, 4].map((i) => (
								<div
									key={i}
									className="flex items-center justify-between gap-4"
								>
									<Skeleton className="h-5 w-1/4" />
									<Skeleton className="h-5 w-1/6" />
									<Skeleton className="h-5 w-1/6" />
									<Skeleton className="h-5 w-1/6" />
								</div>
							))}
						</Card>
					) : filteredCourses.length === 0 ? (
						<Card className="p-8 text-center space-y-3">
							<BookOpen
								size={36}
								className="mx-auto text-text-muted opacity-40"
							/>
							<Text variant="h6" weight="bold" className="text-center">
								No Courses Found
							</Text>
							<Text variant="body-sm" color="muted" className="text-center">
								{searchQuery ||
								levelFilter ||
								semesterFilter ||
								programFilter ||
								scopeFilter ||
								facultyFilter ||
								departmentFilter
									? "No courses match your active filter criteria."
									: "No academic courses have been created yet."}
							</Text>
							{!isUniversityAdmin && (
								<Button
									variant="primary"
									size="sm"
									onClick={onOpenCreateCourse}
									className="mt-2 cursor-pointer"
								>
									<Plus size={14} className="mr-1" /> Add Course
								</Button>
							)}
						</Card>
					) : (
						<DataTable
							columns={[
								{
									header: "Course Code & Title",
									accessor: (c: Course) => (
										<div>
											<div className="font-bold text-primary">{c.code}</div>
											<div className="text-xs text-text-main font-medium">
												{c.title}
											</div>
										</div>
									),
								},
								{
									header: "Level & Program",
									accessor: (c: Course) => (
										<div className="text-xs">
											<span className="font-bold text-text-main">
												{c.level}L
											</span>
											{c.programScope === "program" && (
												<div className="text-[11px] text-primary font-medium mt-0.5">
													{c.targetProgramNames && c.targetProgramNames.length > 0
														? c.targetProgramNames.join(", ")
														: c.targetProgramName || "Program Scoped"}
												</div>
											)}
											{c.programScope === "general" && (
												<div className="text-[10px] text-text-muted mt-0.5">
													All Programs
												</div>
											)}
										</div>
									),
								},
								{
									header: "Semester",
									accessor: (c: Course) => (
										<span className="text-xs font-medium text-text-muted">
											{c.semesterName || "Current"}
										</span>
									),
								},
								{
									header: "Department / Scope",
									accessor: (c: Course) => (
										<div className="text-xs">
											<div className="font-semibold text-text-main">
												{c.departmentName ||
													c.facultyName ||
													c.schoolName ||
													"General / Central"}
											</div>
											<Badge
												variant="default"
												className="text-[10px] uppercase mt-0.5 capitalize"
											>
												{c.owningLevel}
											</Badge>
										</div>
									),
								},
								{
									header: "Assigned Staff",
									accessor: (c: Course) => (
										<Badge variant="default" className="text-xs">
											{c.lecturers?.length || 0} Lecturers
										</Badge>
									),
								},
								{
									header: "Students Registered",
									accessor: (c: Course) => (
										<span className="font-bold text-primary text-xs">
											{(c.registrationCount || 0).toLocaleString()} Students
										</span>
									),
								},
								{
									header: "Actions",
									align: "right",
									accessor: (c: Course) => {
										const isOwner = canManageCourse(c);
										if (!isOwner) {
											if (c.isGrantedToScope) {
												return (
													<div className="flex items-center justify-end gap-1.5">
														<Button
															variant="outline"
															size="sm"
															onClick={() => onCancelGrantForCourse?.(c)}
															title={`Undo / Cancel access grant for ${c.code}`}
															className="h-8 px-2.5 text-xs text-warning hover:bg-warning-surface border-warning-surface cursor-pointer"
														>
															<Undo2 size={13} className="mr-1 text-warning" /> Undo Grant
														</Button>
													</div>
												);
											}
											return (
												<div className="flex items-center justify-end gap-1 text-[11px] text-text-subtle italic">
													<Lock size={12} className="text-text-subtle" />
													<span>Originating Admin Only</span>
												</div>
											);
										}

										return (
											<div className="flex items-center justify-end gap-1.5">
												<Button
													variant="outline"
													size="sm"
													onClick={() => onEditCourse(c)}
													title={`Edit course details for ${c.code}`}
													className="h-8 px-2 text-xs cursor-pointer"
												>
													<Edit2 size={13} className="mr-1" /> Edit
												</Button>
												{onDeleteCourse && (
													<Button
														variant="outline"
														size="sm"
														onClick={() => onDeleteCourse(c.id)}
														title={`Delete course ${c.code}`}
														className="h-8 px-2 text-xs cursor-pointer text-danger hover:bg-danger-surface border-danger-surface"
													>
														<Trash2 size={13} />
													</Button>
												)}
											</div>
										);
									},
								},
							]}
							data={filteredCourses}
							keyExtractor={(c) => c.id}
							currentPage={currentPage}
							onPageChange={(page) => {
								setCurrentPage(page);
								onNeedMoreCourses?.(page * 10);
							}}
						/>
					)}
				</div>
			)}

			{/* Access Grants Queue */}
			{activeTab === "grants" && (
				<div className="space-y-4">
					<TableToolbar
						searchQuery={searchQuery}
						onSearchChange={setSearchQuery}
						searchPlaceholder="Search grants by course code, title, or requester..."
						totalCount={grants.length}
						filteredCount={filteredGrants.length}
						filters={[
							{
								id: "status",
								label: "Status",
								value: statusFilter,
								onChange: setStatusFilter,
								options: [
									{ label: "Pending Approval", value: "pending" },
									{ label: "Approved", value: "approved" },
									{ label: "Rejected", value: "rejected" },
								],
							},
						]}
						onResetFilters={() => {
							setSearchQuery("");
							setStatusFilter("");
						}}
					/>

					{isLoading ? (
						<Card className="p-4 space-y-3">
							{[1, 2, 3].map((i) => (
								<div
									key={i}
									className="flex items-center justify-between gap-4"
								>
									<Skeleton className="h-5 w-1/4" />
									<Skeleton className="h-5 w-1/4" />
									<Skeleton className="h-5 w-1/6" />
								</div>
							))}
						</Card>
					) : filteredGrants.length === 0 ? (
						<Card className="p-8 text-center space-y-3">
							<Share2
								size={36}
								className="mx-auto text-text-muted opacity-40"
							/>
							<Text variant="h6" weight="bold" className="text-center">
								No Access Grants Found
							</Text>
							<Text variant="body-sm" color="muted" className="text-center">
								{searchQuery || statusFilter
									? "No grant requests match your filter criteria."
									: "No cross-department access grants have been requested or offered yet."}
							</Text>
						</Card>
					) : (
						<DataTable
							columns={[
								{
									header: "Target Course",
									accessor: (g: CourseAccessGrant) => (
										<div>
											<div className="font-bold text-primary">
												{g.courseCode}
											</div>
											<div className="text-xs text-text-main">
												{g.courseTitle}
											</div>
										</div>
									),
								},
								{
									header: "Grant Direction",
									accessor: (g: CourseAccessGrant) => (
										<Badge
											variant={
												g.direction === "offered" ? "primary" : "secondary"
											}
											className="capitalize"
										>
											{g.direction}
										</Badge>
									),
								},
								{
									header: "Recipient Scope",
									accessor: (g: CourseAccessGrant) => (
										<div className="text-xs font-medium">
											{g.grantedToDepartmentName ||
												g.grantedToFacultyName ||
												g.grantedToSchoolName ||
												"All Departments"}
										</div>
									),
								},
								{
									header: "Requested By",
									accessor: (g: CourseAccessGrant) => (
										<span className="text-xs text-text-muted">
											{g.requestedBy || "Department Admin"}
										</span>
									),
								},
								{
									header: "Status",
									accessor: (g: CourseAccessGrant) => {
										const badgeVariant =
											g.status === "approved"
												? "success"
												: g.status === "rejected"
													? "danger"
													: "warning";
										return (
											<Badge variant={badgeVariant} className="capitalize">
												{g.status}
											</Badge>
										);
									},
								},
								{
									header: "Actions",
									align: "right",
									accessor: (g: CourseAccessGrant) => {
										if (g.status === "approved") {
											const myDeptId =
												currentUser?.adminScopeId || currentUser?.departmentId;
											const myFacId =
												currentUser?.adminScopeId || currentUser?.facultyId;
											const isRecipient =
												(adminLevel === "department" &&
													(String(g.grantedToDepartmentId) === String(myDeptId) ||
														g.grantedToDepartmentName === currentUser?.departmentName)) ||
												(adminLevel === "faculty" &&
													(String(g.grantedToFacultyId) === String(myFacId) ||
														g.grantedToFacultyName === currentUser?.facultyName)) ||
												adminLevel === "school" ||
												adminLevel === "system" ||
												adminLevel === "university";

											if (isRecipient) {
												return (
													<div className="flex items-center justify-end gap-1.5">
														<Button
															variant="outline"
															size="sm"
															onClick={() => onCancelGrantRecord?.(g)}
															title={`Undo access grant for ${g.courseCode}`}
															className="h-8 px-2.5 text-xs text-warning hover:bg-warning-surface border-warning-surface cursor-pointer"
														>
															<Undo2 size={13} className="mr-1 text-warning" /> Undo Grant
														</Button>
													</div>
												);
											}

											return (
												<span className="text-xs text-text-subtle font-medium italic capitalize">
													Approved
												</span>
											);
										}
										if (g.status !== "pending") {
											return (
												<span className="text-xs text-text-subtle font-medium italic capitalize">
													{g.status}
												</span>
											);
										}
										return (
											<div className="flex items-center justify-end gap-1.5">
												<Button
													variant="outline"
													size="sm"
													onClick={() => onApproveGrant(g.id)}
													className="h-8 px-2 text-xs text-success border-success-surface hover:bg-success-surface cursor-pointer"
												>
													<CheckCircle size={13} className="mr-1" /> Approve
												</Button>
												<Button
													variant="outline"
													size="sm"
													onClick={() => onRejectGrant(g.id)}
													className="h-8 px-2 text-xs text-danger border-danger-surface hover:bg-danger-surface cursor-pointer"
												>
													<XCircle size={13} className="mr-1" /> Reject
												</Button>
											</div>
										);
									},
								},
							]}
							data={filteredGrants}
							keyExtractor={(g) => g.id}
							currentPage={currentPage}
							onPageChange={setCurrentPage}
						/>
					)}
				</div>
			)}

			{/* Exam Settings View */}
			{activeTab === "exam_settings" && (
				<CourseExamSettingsTable
					courses={examSettingsCourses}
					isLoading={isLoading}
					onEditExamSettings={onEditExamSettings || (() => {})}
					isExamOfficer={isExamOfficer}
				/>
			)}
		</div>
	);
}
