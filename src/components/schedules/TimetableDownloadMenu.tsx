import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, FileText, FileSpreadsheet } from "lucide-react";

interface TimetableDownloadMenuProps {
	onExportPdf: () => void;
	onExportCsv: () => void;
	disabled?: boolean;
}

export function TimetableDownloadMenu({
	onExportPdf,
	onExportCsv,
	disabled = false,
}: TimetableDownloadMenuProps) {
	const [isOpen, setIsOpen] = useState(false);
	const menuRef = useRef<HTMLDivElement>(null);

	// Close dropdown when clicking outside
	useEffect(() => {
		if (!isOpen) return;
		function handleClickOutside(e: MouseEvent) {
			if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
				setIsOpen(false);
			}
		}
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [isOpen]);

	return (
		<div className="relative" ref={menuRef}>
			<Button
				variant="outline"
				size="sm"
				disabled={disabled}
				onClick={() => setIsOpen((prev) => !prev)}
				className="h-9 gap-1.5 text-xs cursor-pointer"
				title="Download timetable"
			>
				<Download size={14} />
				<span>Download</span>
			</Button>

			{isOpen && (
				<div className="absolute right-0 top-full mt-1.5 z-50 min-w-[160px] rounded-lg border border-border bg-surface shadow-lg py-1 animate-in fade-in-0 zoom-in-95">
					<button
						type="button"
						className="flex w-full items-center gap-2.5 px-3 py-2 text-xs text-text-main hover:bg-surface-raised transition-colors cursor-pointer"
						onClick={() => {
							onExportPdf();
							setIsOpen(false);
						}}
					>
						<FileText size={14} className="text-red-400 shrink-0" />
						<span>Export as PDF</span>
					</button>
					<button
						type="button"
						className="flex w-full items-center gap-2.5 px-3 py-2 text-xs text-text-main hover:bg-surface-raised transition-colors cursor-pointer"
						onClick={() => {
							onExportCsv();
							setIsOpen(false);
						}}
					>
						<FileSpreadsheet
							size={14}
							className="text-emerald-400 shrink-0"
						/>
						<span>Export as CSV</span>
					</button>
				</div>
			)}
		</div>
	);
}
