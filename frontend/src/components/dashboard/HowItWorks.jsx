import { Upload, FileText, TrendingUp, Download, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// Each step gets its own gradient badge, cycling through the brand colors
// so the row reads as connected but visually distinct — same idea as the
// reference design (purple → cyan → pink), just using our palette.
const STEP_GRADIENTS = [
  'from-[#00A896] to-[#00C9B7]', // primary (teal)
  'from-[#F59E0B] to-[#FBBF24]', // accent (amber)
  'from-[#A01A7D] to-[#C837A3]', // secondary (magenta)
  'from-[#00A896] to-[#00C9B7]', // primary → secondary blend
];

function HowItWorks() {
  const navigate = useNavigate();

  const steps = [
    {
      icon: Upload,
      title: 'Upload Statement',
      description: 'Go to the Reader page and upload a PDF from FNB, Capitec, Standard Bank, Absa, or Nedbank.',
      number: '1',
    },
    {
      icon: FileText,
      title: 'Extract Transactions',
      description: 'The system automatically reads your PDF and extracts every transaction  no manual entry.',
      number: '2',
    },
    {
      icon: TrendingUp,
      title: 'Review & Validate',
      description: 'Check the extracted dates, amounts, and balances against your statement before exporting.',
      number: '3',
    },
    {
      icon: Download,
      title: 'Export Your Data',
      description: 'Download everything as a CSV or Excel file, ready for your records or further analysis.',
      number: '4',
    },
  ];

  return (
    <section className="p-5 xl:p-8">
      <article className="mx-auto max-w-5xl">

        {/* Header */}
        <div className="mb-16 text-center">
          <span className="inline-flex items-center rounded-full bg-[#00A896]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#00A896]">
            How It Works
          </span>
          <h2 className="mt-4 text-3xl font-bold text-slate-900 md:text-4xl">
            From PDF to spreadsheet in four steps
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-slate-500">
            A simple, secure way to turn your bank statements into clean,
            exportable data.
          </p>
        </div>

        {/* Connected Steps */}
        <div className="relative">

          {/* Dotted connector line — sits behind the icon badges, desktop only */}
          <div
            className="pointer-events-none absolute left-0 right-0 top-8 hidden h-px md:block"
            style={{
              backgroundImage:
                'radial-gradient(circle, #F59E0B 1.5px, transparent 1.5px)',
              backgroundSize: '12px 2px',
              backgroundRepeat: 'repeat-x',
            }}
          />

          <div className="grid gap-10 md:grid-cols-4 md:gap-6">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.number} className="relative flex flex-col items-center text-center md:items-center">

                  {/* Icon Badge */}
                  <div
                    className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg shadow-slate-900/10 ${STEP_GRADIENTS[index % STEP_GRADIENTS.length]}`}
                  >
                    <Icon className="h-7 w-7 text-white" strokeWidth={2} />
                  </div>

                  {/* Step number, small badge overlapping icon */}
                  <span className="absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/3 rounded-full border-2 border-white bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                    {step.number}
                  </span>

                  {/* Title */}
                  <h3 className="mt-5 font-semibold text-slate-900">
                    {step.title}
                  </h3>

                  {/* Description */}
                  <p className="mt-2 max-w-[220px] text-sm leading-relaxed text-slate-500">
                    {step.description}
                  </p>

                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div className="mt-16 flex flex-col items-center gap-6 rounded-2xl bg-black p-8 text-center shadow-lg md:p-10">
          <div>
            <h3 className="text-2xl font-bold text-white">Ready to get started?</h3>
            <p className="mt-2 text-base text-white/90">
              Upload your first bank statement and see your data in a whole new way.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/reader')}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 font-semibold text-[#00A896] transition hover:bg-slate-50 hover:text-[#A01A7D]"
          >
            Upload Your First Statement
            <ArrowRight className="h-4 w-4 text-[#F59E0B]" />
          </button>
        </div>

        {/* FAQ */}
        

      </article>
    </section>
  );
}

export default HowItWorks;