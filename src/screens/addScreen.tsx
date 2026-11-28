import "@/lib/reactCompat"
import { connect } from "react-redux"
import { Link } from "react-router-dom"
import { AppHeader } from "@/components/appHeader"
import { page } from "@/lib/pageLayout"
import { buttonClass } from "@/components/ui/buttonClass"
import type { RootState } from "@/store"
import type { ToastItem } from "@/store/slices/toasts"

/** The Add device page. Task 5 replaces this body. */
export function AddScreenView({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader toasts={toasts} />
      <main className={page("pt-6", "max-w-3xl")}>
        <h1 className="text-xl font-semibold tracking-tight">Add device</h1>
        <Link to="/" className={buttonClass({ variant: "outline", className: "mt-4" })}>
          Back to devices
        </Link>
      </main>
    </div>
  )
}

export default connect((state: RootState) => ({ toasts: state.toasts.items }))(AddScreenView)
