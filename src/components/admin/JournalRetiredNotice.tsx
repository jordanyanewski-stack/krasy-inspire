import AdminNav from '@/components/admin/AdminNav'
import { JOURNAL_RETIRED_MESSAGE } from '@/lib/journal-status'

// Shown instead of every admin journal page while the journal database is retired.
export default function JournalRetiredNotice() {
  return (
    <div className="a-shell">
      <AdminNav />
      <main className="a-main a-fade">
        <div className="a-empty">
          <p className="a-empty__title">{JOURNAL_RETIRED_MESSAGE}</p>
        </div>
      </main>
    </div>
  )
}
