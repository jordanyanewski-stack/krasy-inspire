import AdminNav from '@/components/admin/AdminNav'
import JournalRetiredNotice from '@/components/admin/JournalRetiredNotice'
import PostEditor from '@/components/admin/PostEditor'
import { getAllCategories } from '@/lib/categories'
import { JOURNAL_RETIRED } from '@/lib/journal-status'

export default async function NewPostPage() {
  if (JOURNAL_RETIRED) return <JournalRetiredNotice />
  const categories = await getAllCategories()
  return (
    <div className="a-shell">
      <AdminNav />
      <main className="a-main a-fade">
        <PostEditor categories={categories} mode="create" />
      </main>
    </div>
  )
}
