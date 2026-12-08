import type { User, UserRole, Department, Faculty, School } from "@/types";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Edit2,
	KeyRound,
	ShieldOff,
	CheckCircle,
	Eye,
	Loader2,
} from "lucide-react";
import { getAdminLevelRank } from "@/lib/scopeUtils";

interface ActionGuardProps {
	user: User;
	activeTab: UserRole;
	isFacultyAdmin?: boolean;
	loggedInRank: number;
	onEditUser: (user: User) => void;
	onOpenResetPassword: (user: User) => void;
	onToggleStatusTrigger: (user: User) => void;
	onToggleFacultyExamOfficer?: (user: User) => void;
	togglingExamOfficerId?: string | null;
}

function ActionGuard({
	user,
	activeTab,
	isFacultyAdmin = false,
	loggedInRank,
	onEditUser,
	onOpenResetPassword,
	onToggleStatusTrigger,
	onToggleFacultyExamOfficer,
	togglingExamOfficerId,
}: ActionGuardProps) {
	if (isFacultyAdmin && activeTab === "lecturer") {
		const isDeptAdmin = Boolean(user.isDepartmentAdmin);
		const isDeptEo = Boolean(user.isDepartmentExamOfficer);
		const isFacultyEo = Boolean(user.isFacultyExamOfficer);
		const isBlocked = isDeptAdmin || isDeptEo;
		const isBusy = Boolean(togglingExamOfficerId);
		const isThisLoading = togglingExamOfficerId === user.id;
		return (
			<div className="flex items-center justify-end gap-1.5">
				<Button
					variant={isFacultyEo ? "outline" : "primary"}
					size="sm"
					disabled={isBlocked || isBusy}
					onClick={() => onToggleFacultyExamOfficer?.(user)}
					className="h-8 px-2.5 text-xs cursor-pointer disabled:opacity-50"
					title={
						isDeptAdmin
							? "Already a Department Administrator — cannot be designated as Faculty Exam Officer"
							: isDeptEo
								? "Already a Department Exam Officer — cannot be designated as Faculty Exam Officer"
								: isFacultyEo
									? "Remove Faculty Exam Officer designation"
									: "Designate as Faculty Exam Officer"
					}
				>
					{isThisLoading ? (
						<>
							<Loader2 size={13} className="mr-1 animate-spin" />
							{isFacultyEo ? "Removing..." : "Designating..."}
						</>
					) : isFacultyEo ? (
						"Remove Exam Officer"
					) : (
						"Designate Exam Officer"
					)}
				</Button>
			</div>
		);
	}

	const targetRank = getAdminLevelRank(user.role, user.adminLevel);
	const isRestricted = user.role === "admin" && targetRank >= loggedInRank;

	if (isRestricted) {
		return (
			<div className="flex items-center justify-end">
				<span className="text-xs text-text-muted italic px-2 py-1 bg-surface-raised rounded-md border border-border">
					Restricted Scope
				</span>
			</div>
		);
	}

	return (
		<div className="flex items-center justify-end gap-1.5">
			{user.role === "lecturer" && (
				<Link to={`/lecturers/${user.id}` as any}>
					<Button
						variant="outline"
						size="sm"
						className="h-8 px-2 text-xs cursor-pointer text-primary border-primary/30 hover:bg-primary/10"
						title="View Lecturer Details & Stats"
					>
						<Eye size={13} className="mr-1" /> View
					</Button>
				</Link>
			)}

			<Button
				variant="outline"
				size="sm"
				onClick={() => onEditUser(user)}
				className="h-8 px-2 text-xs cursor-pointer"
				title="Edit User Details"
			>
				<Edit2 size={13} className="mr-1" /> Edit
			</Button>

			{!user.requiresPasswordReset && (
				<Button
					variant="outline"
					size="sm"
					onClick={() => onOpenResetPassword(user)}
					className="h-8 px-2 text-xs cursor-pointer text-warning border-warning/30 hover:bg-warning/10"
					title="Force Password Reset"
				>
					<KeyRound size={13} className="mr-1" /> Reset Pass
				</Button>
			)}

			<Button
				variant="outline"
				size="sm"
				onClick={() => onToggleStatusTrigger(user)}
				className={`h-8 px-2 text-xs cursor-pointer ${
					user.isActive
						? "text-danger border-danger/30 hover:bg-danger/10"
						: "text-success border-success/30 hover:bg-success/10"
				}`}
				title={user.isActive ? "Disable Account" : "Enable Account"}
			>
				{user.isActive ? (
					<>
						<ShieldOff size={13} className="mr-1" /> Disable
					</>
				) : (
					<>
						<CheckCircle size={13} className="mr-1" /> Enable
					</>
				)}
			</Button>
		</div>
	);
}

function getUserScopeDisplayName(
	user: User,
	departments: Department[] = [],
	faculties: Faculty[] = [],
	schools: School[] = [],
): string {
	if (user.role === "admin") {
		if (user.adminScopeName) return user.adminScopeName;
		if (user.adminLevel === "department") {
			if (user.departmentName) return user.departmentName;
			const id = user.departmentId || user.adminScopeId;
			const found = departments.find((d) => String(d.id) === String(id));
			if (found) return found.name;
		}
		if (user.adminLevel === "faculty") {
			if (user.facultyName) return user.facultyName;
			const id = user.facultyId || user.adminScopeId;
			const found = faculties.find((f) => String(f.id) === String(id));
			if (found) return found.name;
		}
		if (user.adminLevel === "school") {
			if (user.schoolName) return user.schoolName;
			const id = user.schoolId || user.adminScopeId;
			const found = schools.find((s) => String(s.id) === String(id));
			if (found) return found.name;
		}
		if (user.adminLevel === "system" || user.adminLevel === "university") {
			return "System Wide";
		}
		return user.departmentName || "General Scope";
	}

	// Lecturer or Student
	if (user.departmentName) return user.departmentName;
	if (user.departmentId) {
		const found = departments.find(
			(d) => String(d.id) === String(user.departmentId),
		);
		if (found) return found.name;
	}
	return "General Scope";
}

interface BuildColumnsProps {
	activeTab: UserRole;
	isFacultyAdmin?: boolean;
	viewerAdminLevel?: string;
	viewerScopeId?: string;
	loggedInRank: number;
	selectedUserIds: string[];
	paginatedUsers: User[];
	departments?: Department[];
	faculties?: Faculty[];
	schools?: School[];
	onToggleSelectUser: (id: string) => void;
	onToggleSelectAll: () => void;
	onEditUser: (user: User) => void;
	onOpenResetPassword: (user: User) => void;
	onToggleStatusTrigger: (user: User) => void;
	onToggleFacultyExamOfficer?: (user: User) => void;
	togglingExamOfficerId?: string | null;
}

export function buildUsersColumns({
	activeTab,
	isFacultyAdmin = false,
	viewerAdminLevel,
	loggedInRank,
	selectedUserIds,
	paginatedUsers,
	departments = [],
	faculties = [],
	schools = [],
	onToggleSelectUser,
	onToggleSelectAll,
	onEditUser,
	onOpenResetPassword,
	onToggleStatusTrigger,
	onToggleFacultyExamOfficer,
	togglingExamOfficerId,
}: BuildColumnsProps) {
	const isAllPaginatedSelected =
		paginatedUsers.length > 0 &&
		paginatedUsers.every((u) => selectedUserIds.includes(u.id));

	const hideCheckboxes = isFacultyAdmin && activeTab === "lecturer";

	return [
		...(!hideCheckboxes
			? [
					{
						header: (
							<input
								type="checkbox"
								checked={isAllPaginatedSelected}
								onChange={onToggleSelectAll}
								className="w-4 h-4 rounded text-primary border-border focus:ring-primary cursor-pointer align-middle"
								title="Select all on current page"
							/>
						),
						className: "w-10 text-center",
						accessor: (user: User) => (
							<input
								type="checkbox"
								checked={selectedUserIds.includes(user.id)}
								onChange={() => onToggleSelectUser(user.id)}
								className="w-4 h-4 rounded text-primary border-border focus:ring-primary cursor-pointer align-middle"
							/>
						),
					},
				]
			: []),
		{
			header: "User / Identity",
			accessor: (user: User) => {
				const showLecturerProfileLink =
					user.role === "lecturer" &&
					!(isFacultyAdmin && activeTab === "lecturer");

				// Determine which exam officer badge(s) to show based on the viewer's scope.
				// A dept admin only sees the badge for their own dept's exam officer.
				// A faculty admin (lecturer tab) sees faculty EO and dept EO badges.
				// School/higher admins see all exam officer badges with scope labels.
				let examOfficerBadge: React.ReactNode = null;
				if (isFacultyAdmin && activeTab === "lecturer") {
					// Faculty admin lecturer tab — already scoped correctly by the API
					examOfficerBadge = (
						<>
							{user.isFacultyExamOfficer && (
								<Badge
									variant="outline"
									className="border-amber-500/40 bg-amber-500/10 py-0 text-[10px] font-semibold text-amber-500"
								>
									Faculty Exam Officer
								</Badge>
							)}
							{user.isDepartmentExamOfficer && (
								<Badge
									variant="outline"
									className="border-indigo-500/40 bg-indigo-500/10 py-0 text-[10px] font-semibold text-indigo-400"
								>
									Dept. Exam Officer
								</Badge>
							)}
						</>
					);
				} else if (viewerAdminLevel === "department") {
					// Dept admin: only badge the exam officer assigned to THIS department.
					// isDepartmentExamOfficer is true only when the user's exam officer
					// scope_department matches the viewer's department scope.
					if (user.isDepartmentExamOfficer) {
						examOfficerBadge = (
							<Badge
								variant="outline"
								className="border-amber-500/40 bg-amber-500/10 py-0 text-[10px] font-semibold text-amber-500"
							>
								Exam Officer
							</Badge>
						);
					}
					// isFacultyExamOfficer or generic isExamOfficer from a higher scope → no badge for dept admin
				} else if (user.isExamOfficer) {
					// School/higher admins: show with scope label when available
					const label = user.isFacultyExamOfficer
						? "Faculty Exam Officer"
						: user.isDepartmentExamOfficer
							? "Dept. Exam Officer"
							: "Exam Officer";
					examOfficerBadge = (
						<Badge
							variant="outline"
							className="border-amber-500/40 bg-amber-500/10 py-0 text-[10px] font-semibold text-amber-500"
						>
							{label}
						</Badge>
					);
				}

				const identityContent = (
					<>
						<div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0 group-hover:bg-primary/20 transition-colors">
							{(user.name || "U")[0].toUpperCase()}
						</div>
						<div>
							<div
								className={`font-semibold text-text-main text-sm flex items-center gap-1.5 ${showLecturerProfileLink ? "group-hover:text-primary transition-colors underline-offset-2 group-hover:underline" : ""}`}
							>
								<span>{user.name}</span>
								{user.isDepartmentAdmin && (
									<Badge
										variant="outline"
										className="border-primary/40 bg-primary/10 py-0 text-[10px] font-semibold text-primary"
									>
										Department Admin
									</Badge>
								)}
								{examOfficerBadge}
								{user.requiresPasswordReset && (
									<Badge
										variant="warning"
										className="text-[10px] py-0 px-1.5 font-normal"
									>
										Reset
									</Badge>
								)}
							</div>
							<div className="text-xs text-text-muted">
								{user.email || "No email"}
							</div>
						</div>
					</>
				);

				return showLecturerProfileLink ? (
					<Link
						to={`/lecturers/${user.id}` as any}
						className="flex items-center gap-3 group cursor-pointer"
					>
						{identityContent}
					</Link>
				) : (
					<div className="flex items-center gap-3">{identityContent}</div>
				);
			},
		},
		{
			header: "Identifier",
			accessor: (user: User) => (
				<div className="font-mono text-xs text-text-main font-semibold">
					{user.identifier || "N/A"}
				</div>
			),
		},
		{
			header: "Scope / Department",
			accessor: (user: User) => {
				const scopeDisplayName = getUserScopeDisplayName(
					user,
					departments,
					faculties,
					schools,
				);

				return (
					<div className="text-xs">
						{user.role === "admin" ? (
							<div className="flex flex-col gap-1 items-start">
								<span className="text-text-main font-medium">
									{scopeDisplayName}
								</span>
							</div>
						) : (
							<span className="text-text-main font-medium">
								{scopeDisplayName}
							</span>
						)}
					</div>
				);
			},
		},
		...(activeTab === "student"
			? [
					{
						header: "Academic Level",
						accessor: (user: User) => (
							<Badge variant="outline" className="text-xs">
								{user.level ? `${user.level}L` : "Unassigned"}
							</Badge>
						),
					},
					{
						header: "Role / Rep Status",
						accessor: (user: User) =>
							user.isClassRep ? (
								<Badge variant="success" className="text-xs font-semibold">
									Class Rep
								</Badge>
							) : (
								<span className="text-xs text-text-muted">Student</span>
							),
					},
				]
			: []),
		{
			header: "Account Status",
			accessor: (user: User) => (
				<Badge
					variant={user.isActive ? "success" : "danger"}
					className="text-xs"
				>
					{user.isActive ? "Active" : "Disabled"}
				</Badge>
			),
		},
		{
			header: "Actions",
			className: "text-right",
			accessor: (user: User) => (
				<ActionGuard
					user={user}
					activeTab={activeTab}
					isFacultyAdmin={isFacultyAdmin}
					loggedInRank={loggedInRank}
					onEditUser={onEditUser}
					onOpenResetPassword={onOpenResetPassword}
					onToggleStatusTrigger={onToggleStatusTrigger}
					onToggleFacultyExamOfficer={onToggleFacultyExamOfficer}
					togglingExamOfficerId={togglingExamOfficerId}
				/>
			),
		},
	];
}
