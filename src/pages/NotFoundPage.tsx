import { Orb } from '../components/art'
import { ButtonLink, PageTitle } from '../components/ui'
import { useI18n } from '../i18n/context'

export function NotFoundPage() {
  const { t } = useI18n()
  return (
    <section className="flex flex-col items-center gap-5 py-16 text-center">
      <Orb category="all" className="size-32 animate-float" />
      <PageTitle title={t('notFound.title')} />
      <h1 className="text-3xl font-semibold tracking-tight">{t('notFound.title')}</h1>
      <ButtonLink to="/" variant="secondary">
        {t('notFound.back')}
      </ButtonLink>
    </section>
  )
}
