import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Sparkles, 
  X, 
  Search, 
  Layers, 
  Clock, 
  Flame, 
  ArrowRight 
} from 'lucide-react';
import { Button, Badge } from '@/components/ui';
import { 
  ARCHITECTURE_TEMPLATES, 
  ArchitectureTemplate,
  getTemplateTitle,
  getTemplateDesc,
  getTemplateCover 
} from '@/templates';

export interface TemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTemplate: (template: ArchitectureTemplate) => void;
}

export function TemplatesModal({
  isOpen,
  onClose,
  onApplyTemplate,
}: TemplatesModalProps) {
  const { t, i18n } = useTranslation('templates');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentLang = (i18n.language || 'zh').startsWith('en') ? 'en' : 'zh';

  const allCategoryDefinitions = [
    { id: 'all', label: t('categoryAll') },
    { id: 'microservice', label: t('categoryMicroservice') },
    { id: 'database', label: t('categoryDatabase') },
    { id: 'ai', label: t('categoryAi') },
    { id: 'devtools', label: t('categoryDevtools') },
    { id: 'hotel', label: t('categoryHotel') },
    { id: 'ddd', label: t('categoryDdd') },
    { id: 'cloudnative', label: t('categoryCloudnative') },
  ];

  const visibleTemplates = ARCHITECTURE_TEMPLATES.filter((tpl) => !tpl.hidden);
  const activeCategories = new Set<string>(visibleTemplates.map((tpl) => tpl.category));
  const categories = allCategoryDefinitions.filter(
    (cat) => cat.id === 'all' || activeCategories.has(cat.id)
  );

  const filteredTemplates = visibleTemplates.filter((tpl) => {
    const matchCategory = selectedCategory === 'all' || tpl.category === selectedCategory;
    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchCategory;

    const titleZh = tpl.titleI18n?.zh || tpl.title;
    const titleEn = tpl.titleI18n?.en || '';
    const descZh = tpl.descI18n?.zh || tpl.desc;
    const descEn = tpl.descI18n?.en || '';

    const matchQuery =
      titleZh.toLowerCase().includes(query) ||
      titleEn.toLowerCase().includes(query) ||
      descZh.toLowerCase().includes(query) ||
      descEn.toLowerCase().includes(query);

    return matchCategory && matchQuery;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-150 ease-spring">
      <div 
        data-testid="templates-modal"
        className="relative w-full max-w-4xl bg-card border border-white/[0.08] rounded-2xl shadow-elevation-modal overflow-hidden flex flex-col max-h-[85vh] text-card-foreground transition-all duration-200 animate-in fade-in zoom-in-95 ease-spring"
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4.5 border-b border-border/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary shadow-keycap">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">{t('modalTitle')}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t('subtitle')}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            data-testid="close-templates-btn"
            className="text-muted-foreground hover:text-foreground transition p-1.5 rounded-lg hover:bg-muted"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* 分类 Tag 与搜索栏 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 px-6 py-3.5 border-b border-border/60 bg-muted/20">
          {/* 分类过滤器 */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-primary/15 text-primary border border-primary/30 font-semibold shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* 搜索框 */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full bg-background/50 border border-border/40 rounded-lg pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60"
            />
          </div>
        </div>

        {/* 模板网格卡片列表 */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4.5 flex-1 scrollbar-thin">
          {filteredTemplates.map((tpl) => {
            const displayTitle = getTemplateTitle(tpl, currentLang);
            const displayDesc = getTemplateDesc(tpl, currentLang);
            const displayCover = getTemplateCover(tpl, currentLang);
            const categoryLabel = categories.find((c) => c.id === tpl.category)?.label || tpl.categoryLabel;
            const isZhOnly = currentLang === 'en' && !tpl.titleI18n?.en;

            return (
              <div
                key={tpl.id}
                data-testid={`template-card-${tpl.id}`}
                className={`group relative flex flex-col justify-between p-4.5 rounded-xl border bg-card hover:bg-muted/30 transition-all duration-200 hover:shadow-xl ${
                  tpl.featured
                    ? 'border-primary/60 hover:border-primary shadow-sm'
                    : 'border-border hover:border-border'
                }`}
              >
                <div>
                  {/* 封面与 Badge */}
                  <div className="relative h-36 rounded-lg overflow-hidden border border-border mb-3.5 bg-muted">
                    <img
                      src={displayCover}
                      alt={displayTitle}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90 group-hover:opacity-100"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <Badge variant="slate" className="backdrop-blur-md bg-black/60 border-white/20 text-xs text-white">
                        {categoryLabel}
                      </Badge>
                      {tpl.featured && (
                        <Badge variant="cyan" className="backdrop-blur-md text-xs gap-1">
                          <Flame className="w-3.5 h-3.5 fill-current text-cyan-400" />
                          <span>{t('featuredBadge')}</span>
                        </Badge>
                      )}
                      {isZhOnly && (
                        <Badge variant="slate" className="backdrop-blur-md bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] px-1.5 py-0.5">
                          {t('zhOnlyBadge')}
                        </Badge>
                      )}
                    </div>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-xs font-mono text-white">
                      <span className="flex items-center gap-1 bg-black/60 px-2.5 py-0.5 rounded backdrop-blur-sm border border-white/20">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{tpl.sceneCount} {t('scenesCount')}</span>
                      </span>
                      <span className="flex items-center gap-1 bg-black/60 px-2.5 py-0.5 rounded backdrop-blur-sm border border-white/20">
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{tpl.estimatedDuration}s</span>
                      </span>
                    </div>
                  </div>

                  {/* 标题与描述 */}
                  <h4 className="text-sm font-bold text-foreground group-hover:text-primary transition line-clamp-1">
                    {displayTitle}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                    {displayDesc}
                  </p>
                </div>

                {/* 底部克隆操作按键 */}
                <div className="pt-3.5 mt-3.5 border-t border-border flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-mono">
                    {tpl.dsl.meta.viewport.width} × {tpl.dsl.meta.viewport.height}
                  </span>

                  <Button
                    size="sm"
                    variant="cyan"
                    data-testid={`apply-template-${tpl.id}`}
                    onClick={() => {
                      onApplyTemplate(tpl);
                      onClose();
                    }}
                    className="h-8 text-xs gap-1.5 font-medium shadow-sm"
                  >
                    <span>{t('applyTemplate')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
