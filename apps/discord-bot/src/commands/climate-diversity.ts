import {
  renderCountryClimatesSvg,
  renderDiversityRankingSvg,
  resolveTheme,
  svgToPng,
} from '@atmosfera/charts';
import {
  CLIMATE_DIVERSITY,
  CONTINENTS,
  completeCountryList,
  continentMap,
  countryMaps,
  rankByDiversity,
  resolveCountries,
} from '@atmosfera/climate';
import { Command } from '@sapphire/framework';
import { AttachmentBuilder } from 'discord.js';
import { chatInputRegisterOptions } from '../lib/commandScope';
import { applyScopeToBuilder, registerScope } from '../lib/permissions';
import { addThemeOption, getThemeOption } from '../lib/theme-option';

const SCOPE = { baseline: 'everyone' } as const;
registerScope('climate-diversity', SCOPE);

const MAX_COUNTRIES = 10;
const MAX_ALT_TEXT = 1024;

const shorten = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export class ClimateDiversityCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      requiredClientPermissions: ['SendMessages', 'AttachFiles'],
      preconditions: ['AtmosferaScope'],
    });
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand(
      (builder) =>
        applyScopeToBuilder(
          addThemeOption(
            builder
              .setName('climate-diversity')
              .setDescription('Rank countries by how many climate types they have')
              .addStringOption((opt) =>
                opt
                  .setName('continent')
                  .setDescription('Rank every country on a continent')
                  .addChoices(CONTINENTS.map((name) => ({ name, value: name }))),
              )
              .addStringOption((opt) =>
                opt
                  .setName('countries')
                  .setDescription(
                    `Up to ${MAX_COUNTRIES}, separated by commas. Just one shows all its climates`,
                  )
                  .setAutocomplete(true),
              ),
          ),
          SCOPE,
        ),
      chatInputRegisterOptions(),
    );
  }

  public override async autocompleteRun(interaction: Command.AutocompleteInteraction) {
    const choices = completeCountryList(
      interaction.options.getFocused(),
      CLIMATE_DIVERSITY.countries,
    );
    await interaction.respond(choices.map((name) => ({ name, value: name })));
  }

  public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
    const continent = interaction.options.getString('continent');
    const list = interaction.options.getString('countries');
    const theme = resolveTheme(getThemeOption(interaction));
    // The text can repeat what the user typed, so it must not ping anyone.
    const reject = (content: string) =>
      interaction.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });

    if (Boolean(continent) === Boolean(list)) {
      await reject(
        `Pick a \`continent\`, or list up to ${MAX_COUNTRIES} \`countries\` (like \`Chile, Japan, Kenya\`), but not both.`,
      );
      return;
    }

    const region = CONTINENTS.find((name) => name === continent);
    let countries = CLIMATE_DIVERSITY.countries.filter((c) => c.continent === region);
    if (list) {
      const resolved = resolveCountries(list, CLIMATE_DIVERSITY.countries);
      const problems = [
        ...resolved.unknown.map(
          (input) => `I don't know a country called "${shorten(input, 40)}".`,
        ),
        ...resolved.ambiguous.map(
          ({ input, matches }) =>
            `"${shorten(input, 40)}" could be ${matches.slice(0, 5).join(', ')}${matches.length > 5 ? ' or others' : ''}. Which one?`,
        ),
      ];
      if (problems.length) {
        await reject(problems.slice(0, 5).join('\n'));
        return;
      }
      countries = resolved.countries;
      if (!countries.length || countries.length > MAX_COUNTRIES) {
        await reject(`List between 1 and ${MAX_COUNTRIES} countries, separated by commas.`);
        return;
      }
    }

    await interaction.deferReply();

    const [only] = countries;
    const single = list && countries.length === 1 ? only : undefined;
    const title = continent ? `Climate diversity in ${continent}` : 'Climate diversity compared';
    const svg = single
      ? renderCountryClimatesSvg(single, CLIMATE_DIVERSITY, countryMaps(single.name), theme)
      : renderDiversityRankingSvg(
          title,
          countries,
          CLIMATE_DIVERSITY,
          theme,
          region && continentMap(region),
        );
    const description = single
      ? `Climate types in ${single.name} by share of area, with a map`
      : `Countries by number of climate types: ${rankByDiversity(countries)
          .map((c) => `${c.name} ${Object.keys(c.base).length}`)
          .join(', ')}`;
    await interaction.editReply({
      content: single
        ? `**${single.name}**: climate types by share of area.`
        : `**${title}**: ranked by standard Köppen climate types.`,
      files: [
        new AttachmentBuilder(svgToPng(svg), {
          name: 'climate-diversity.png',
          description: shorten(description, MAX_ALT_TEXT),
        }),
      ],
    });
  }
}
