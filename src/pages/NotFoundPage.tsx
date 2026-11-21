import { ButtonLink, PageTitle } from '../components/ui'
import { useI18n } from '../i18n/context'

export function NotFoundPage() {
  const { t } = useI18n()
  return (
    <section className="space-y-4 py-16 text-center">
      <PageTitle title={t('notFound.title')} />
      <h1 className="text-2xl font-bold">{t('notFound.title')}</h1>
      <ButtonLink to="/" variant="secondary">
        {t('notFound.back')}
      </ButtonLink>
    </section>
  )
}
