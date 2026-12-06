import {
	LayoutDashboard,
	Calendar,
	CalendarRange,
	NotebookPen,
	MapPin,
	AlertTriangle,
	ClipboardList,
	BookOpen,
	Settings,
	Building2,
	Users,
	UserShield,
	ShieldCheck,
	Bell,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AdminLevel } from "@/types";

export interface NavChildItem {
	label: string;
	to: string;
}

export interface NavItem {
	label: string;
	icon: ReactNode;
	to: string;
	children?: NavChildItem[];
	adminLevels?: AdminLevel[];
}

export interface NavGroup {
	title: string;
	items: NavItem[];
}

export const EXAM_OFFICER_ALLOWED_ROUTES: readonly string[] = [
	"/dashboard",
	"/exams",
	"/courses",
	"/venues",
	"/notifications",
	"/settings",
] as const;

export function isRouteAllowedForExamOfficer(path: string): boolean {
	if (path.startsWith("/dashboard/analytics")) {
		return false;
	}
	return EXAM_OFFICER_ALLOWED_ROUTES.some(
		(allowed) => path === allowed || path.startsWith(`${allowed}/`),
	);
}

export const NAV_GROUPS: NavGroup[] = [
	{
		title: "Overview",
		items: [
			{
				label: "Dashboard",
				icon: <LayoutDashboard size={18} />,
				to: "/dashboard",
			},
		],
	},
	{
		title: "Scheduling & Venues",
		items: [
			{
				label: "Timetables",
				icon: <Calendar size={18} />,
				to: "/schedules",
				adminLevels: ["school", "faculty", "department"],
			},
			{
				label: "Exam Timetable",
				icon: <NotebookPen size={18} />,
				to: "/exams",
				adminLevels: ["school", "faculty", "department"],
			},
			{
				label: "Sessions & Semesters",
				icon: <CalendarRange size={18} />,
				to: "/semesters",
				adminLevels: ["school"],
			},
			{
				label: "Venues & Facilities",
				icon: <MapPin size={18} />,
				to: "/venues",
				adminLevels: ["school", "faculty", "department"],
			},
		],
	},
	{
		title: "Management",
		items: [
			{
				label: "Hierarchy Tree",
				icon: <Building2 size={18} />,
				to: "/hierarchy",
			},
			{
				label: "Courses & Sharing",
				icon: <BookOpen size={18} />,
				to: "/courses",
				adminLevels: ["school", "faculty", "department"],
			},
			{
				label: "Discrepancy Requests",
				icon: <AlertTriangle size={18} />,
				to: "/requests",
				adminLevels: ["school", "faculty", "department"],
			},
			{
				label: "Class Rep Reports",
				icon: <ClipboardList size={18} />,
				to: "/reports",
				adminLevels: ["department"],
			},
			{
				label: "Students",
				icon: <Users size={18} />,
				to: "/students",
			},
			{
				label: "Staff Directory",
				icon: <UserShield size={18} />,
				to: "/users",
			},
		],
	},
	{
		title: "System",
		items: [
			{
				label: "Audit Logs",
				icon: <ShieldCheck size={18} />,
				to: "/audit-logs",
				adminLevels: ["system"],
			},
			{
				label: "Notifications",
				icon: <Bell size={18} />,
				to: "/notifications",
			},
			{
				label: "Settings",
				icon: <Settings size={18} />,
				to: "/settings",
			},
		],
	},
];
