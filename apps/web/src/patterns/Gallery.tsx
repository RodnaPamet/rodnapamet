import {
  Alert,
  Card,
  Cards,
  Choices,
  FileField,
  Invitation,
  Lead,
  Loading,
  Pager,
  Parchment,
  RibbonButton,
  RibbonLink,
  Rows,
  SelectField,
  Slip,
  Stripe,
  Table,
  TextArea,
  TextField,
} from '@rodnapamet/ui';
import { useLocale } from 'next-intl';
import { MEDIA } from '../media.ts';
import { addressOf } from '../shell/places.ts';
import { photo } from './photo.tsx';
import { Removal } from './Removal.tsx';
import { Sample } from './Sample.tsx';
import { SampleForm } from './SampleForm.tsx';
import { useTexts } from './texts.ts';

const HERE = '/obraztsi';

/** Every part from which the new sections are made, in all its states. */
export function Gallery() {
  const { title, index: t, nothingSaved } = useTexts();
  const locale = useLocale();
  const here = addressOf(HERE, locale);
  return (
    <Sample here={HERE}>
      <Stripe tone="red" level={1}>
        {title}
      </Stripe>
      <Parchment>
        <Lead>{t.about}</Lead>
      </Parchment>

      <Stripe tone="green" id="screens">
        {t.screens}
      </Stripe>
      <Parchment>
        <Cards label={t.screens}>
          <Card
            href={addressOf('/obraztsi/selo', locale)}
            title={t.village.title}
            picture={photo(MEDIA.village)}
          >
            {t.village.about}
          </Card>
          <Card href={addressOf('/obraztsi/prazno-selo', locale)} title={t.empty.title}>
            {t.empty.about}
          </Card>
          <Card
            href={addressOf('/obraztsi/arhiv', locale)}
            title={t.item.title}
            picture={photo(MEDIA.house.src)}
          >
            {t.item.about}
          </Card>
          <Card href={addressOf('/obraztsi/darvo', locale)} title={t.tree.title} tone="red">
            {t.tree.about}
          </Card>
        </Cards>
      </Parchment>

      <Stripe tone="green" id="lists">
        {t.lists}
      </Stripe>
      <Parchment>
        <Slip
          label={t.sections.label}
          here={`${here}#lists`}
          links={t.sections.links.map((text, at) => ({
            href: at === 0 ? `${here}#lists` : `#lists-${at}`,
            text,
          }))}
        />
        <Rows
          label={t.places.label}
          rows={t.places.rows.map((row, at) => ({ ...row, href: `#place-${at}` }))}
        />
        <Pager
          label={t.pager.label}
          where={t.pager.where}
          back={{ href: '#lists', text: t.pager.back }}
          on={{ href: '#lists', text: t.pager.on }}
        />
        <Table {...t.table} />
      </Parchment>

      <Stripe tone="green" id="states">
        {t.states}
      </Stripe>
      <Parchment>
        <Loading label={t.loading} />
        <Invitation
          title={t.invitation.title}
          action={<RibbonLink href="#forms">{t.invitation.action}</RibbonLink>}
        >
          {t.invitation.text}
        </Invitation>
        <Alert tone="success">{t.success}</Alert>
        <Alert tone="error">{t.error}</Alert>
      </Parchment>

      <Stripe tone="green" id="forms">
        {t.forms}
      </Stripe>
      <Parchment>
        <SampleForm label={t.forms} answer={nothingSaved}>
          <TextField
            name="title"
            label={t.form.title.label}
            defaultValue={t.form.title.value}
            required
          />
          <TextField
            name="year"
            label={t.form.year.label}
            hint={t.form.year.hint}
            error={t.form.year.error}
            defaultValue="2932"
          />
          <SelectField name="kind" label={t.form.kind.label}>
            {t.form.kind.options.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </SelectField>
          <TextArea name="story" label={t.form.story.label} />
          <FileField name="file" label={t.form.file.label} hint={t.form.file.hint} />
          <Choices
            name="who"
            question={t.form.who.question}
            options={t.form.who.options}
            chosen={['all']}
          />
          <Choices
            several
            name="agree"
            question={t.form.agree.question}
            options={t.form.agree.options}
          />
          <RibbonButton type="submit">{t.form.send}</RibbonButton>
        </SampleForm>
      </Parchment>

      <Stripe tone="green" id="questions">
        {t.questions}
      </Stripe>
      <Parchment>
        <Removal t={t.removal} />
      </Parchment>
    </Sample>
  );
}
