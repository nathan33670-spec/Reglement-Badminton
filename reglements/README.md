# Règlements actuels (copie des textes officiels FFBaD)

Copie des **62 textes officiels** utilisés par l'application, téléchargés le
**07/12/2026** depuis le [Guide du Badminton](https://gdb.ffbad.org) de la
Fédération Française de Badminton (saison **2026-2027**) et les
[Règles officielles du badminton](https://echange.ffbad.org/index.php/s/MxWt2qiWBgyK4Kq).

- `pdf/` : les PDF officiels, tels que publiés par la FFBaD ;
- `corpus.json` : le texte extrait de chaque page (utilisé par la version en ligne et par l'application).

Cette copie sert de source à la [version en ligne](https://nathan33670-spec.github.io/Reglement-Badminton/) de
l'application, qui ne se met pas à jour toute seule. **Seul le texte officiel publié par la FFBaD fait foi** :
en cas de doute, consultez la source officielle (liens ci-dessous).

Mettre à jour cette copie (nouvelle saison ou nouveaux textes), puis committer le dossier :

```bash
python telecharger_textes.py --data reglements --forcer                      # saison par défaut
python telecharger_textes.py --data reglements --forcer --saison 2027-2028   # autre saison
```

### Règles du jeu

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| ROB | Règles officielles du badminton (traduction FFBaD des Laws of Badminton BWF) | [ReglesOfficiellesBadminton.pdf](pdf/ReglesOfficiellesBadminton.pdf) | [lien](https://echange.ffbad.org/index.php/s/MxWt2qiWBgyK4Kq/download) |
| GUI03.00 | 03.00 Règles du jeu (renvois et règles applicables) | [GUI03.00_VS_ReglesduJeu.pdf](pdf/GUI03.00_VS_ReglesduJeu.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.00_VS_ReglesduJeu.pdf) |

### Règlement général des compétitions

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| GUI03.01 | 03.01 Règlement général des compétitions (RGC) | [GUI03.01_VS_ReglementGeneralCompetitions.pdf](pdf/GUI03.01_VS_ReglementGeneralCompetitions.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01_VS_ReglementGeneralCompetitions.pdf) |
| GUI03.01A01 | 03.01.A01 Invitation à une compétition | [GUI03.01A01_VS_Invitation.pdf](pdf/GUI03.01A01_VS_Invitation.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A01_VS_Invitation.pdf) |
| GUI03.01A02 | 03.01.A02 Règlement particulier d'une compétition | [GUI03.01A02_VS_ReglementParticulier.pdf](pdf/GUI03.01A02_VS_ReglementParticulier.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A02_VS_ReglementParticulier.pdf) |
| GUI03.01A03 | 03.01.A03 Convocation à une compétition | [GUI03.01A03_VS_Convocation.pdf](pdf/GUI03.01A03_VS_Convocation.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A03_VS_Convocation.pdf) |
| GUI03.01A04 | 03.01.A04 Placement des têtes de série et des places vacantes | [GUI03.01A04_VS_Placement_TdS.pdf](pdf/GUI03.01A04_VS_Placement_TdS.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A04_VS_Placement_TdS.pdf) |
| GUI03.01A05 | 03.01.A05 Distribution des têtes de série et séparation par provenance | [GUI03.01A05_VS_Distribution_TdS.pdf](pdf/GUI03.01A05_VS_Distribution_TdS.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A05_VS_Distribution_TdS.pdf) |
| GUI03.01A06 | 03.01.A06 Méthode de tirage au sort des tableaux | [GUI03.01A06_VS_Tirage_au_sort.pdf](pdf/GUI03.01A06_VS_Tirage_au_sort.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A06_VS_Tirage_au_sort.pdf) |
| GUI03.01A07 | 03.01.A07 Durées moyennes indicatives des matches | [GUI03.01A07_VS_Duree_match.pdf](pdf/GUI03.01A07_VS_Duree_match.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A07_VS_Duree_match.pdf) |
| GUI03.01A08 | 03.01.A08 Terrain Poussins | [GUI03.01A08_VS_Terrain_Poussin.pdf](pdf/GUI03.01A08_VS_Terrain_Poussin.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A08_VS_Terrain_Poussin.pdf) |
| GUI03.01A09 | 03.01.A09 Définitions des compétitions | [GUI03.01A09_VS_DefinitionCompetition.pdf](pdf/GUI03.01A09_VS_DefinitionCompetition.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A09_VS_DefinitionCompetition.pdf) |
| GUI03.01A10 | 03.01.A10 Interdiction de conseil aux jeunes joueurs | [GUI03.01A10_VS_InterdictionConseilJeunesJoueurs.pdf](pdf/GUI03.01A10_VS_InterdictionConseilJeunesJoueurs.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A10_VS_InterdictionConseilJeunesJoueurs.pdf) |
| GUI03.01A12 | 03.01.A12 Formats des tableaux et des compétitions | [GUI03.01A12_VS_FormatsTableaux&Competitions.pdf](pdf/GUI03.01A12_VS_FormatsTableaux%26Competitions.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A12_VS_FormatsTableaux%26Competitions.pdf) |
| GUI03.01A13 | 03.01.A13 Logiciels compétition agréés | [GUI03.01A13_VS_LogicielsCompetitionAgrees.pdf](pdf/GUI03.01A13_VS_LogicielsCompetitionAgrees.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A13_VS_LogicielsCompetitionAgrees.pdf) |
| GUI03.01A14 | 03.01.A14 Rencontres nocturnes | [GUI03.01A14_VS_RencontresNocturnes.pdf](pdf/GUI03.01A14_VS_RencontresNocturnes.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.01/GUI03.01A14_VS_RencontresNocturnes.pdf) |

### Règlements sportifs généraux

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| GUI03.02 | 03.02 Autorisation et homologation des tournois | [GUI03.02_VS_AutorisationHomologationTournois.pdf](pdf/GUI03.02_VS_AutorisationHomologationTournois.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.02_VS_AutorisationHomologationTournois.pdf) |
| GUI03.04 | 03.04 Intégration des résultats | [GUI03.04_VS_ReglementIntegrationResultats.pdf](pdf/GUI03.04_VS_ReglementIntegrationResultats.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.04_VS_ReglementIntegrationResultats.pdf) |
| GUI03.06 | 03.06 Règlement du classement des joueurs | [GUI03.06_VS_ReglementClassement.pdf](pdf/GUI03.06_VS_ReglementClassement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.06/GUI03.06_VS_ReglementClassement.pdf) |
| GUI03.06A01 | 03.06.A01 Coefficients du calcul du classement | [GUI03.06A01_VS_CoefficientsUtilisesCalculClassement.pdf](pdf/GUI03.06A01_VS_CoefficientsUtilisesCalculClassement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.06/GUI03.06A01_VS_CoefficientsUtilisesCalculClassement.pdf) |
| GUI03.07 | 03.07 Tenues vestimentaires et publicité | [GUI03.07_VS_PubliciteTenue.pdf](pdf/GUI03.07_VS_PubliciteTenue.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.07/GUI03.07_VS_PubliciteTenue.pdf) |
| GUI03.07A01 | 03.07.A01 Tenues pour les championnats de France individuels | [GUI03.07A01_VS_TenuesChampionnatsdeFrance.pdf](pdf/GUI03.07A01_VS_TenuesChampionnatsdeFrance.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.07/GUI03.07A01_VS_TenuesChampionnatsdeFrance.pdf) |
| GUI03.08 | 03.08 Publicité sur la surface de jeu | [GUI03.08_VS_PubliciteSurfaceJeu.pdf](pdf/GUI03.08_VS_PubliciteSurfaceJeu.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.08_VS_PubliciteSurfaceJeu.pdf) |
| GUI03.09 | 03.09 Plateau MiniBad | [GUI03.09_VS_PlateauMiniBad.pdf](pdf/GUI03.09_VS_PlateauMiniBad.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.09_VS_PlateauMiniBad.pdf) |
| GUI03.10 | 03.10 Rencontre départementale jeunes | [GUI03.10_VS_RencontreDepJeunes.pdf](pdf/GUI03.10_VS_RencontreDepJeunes.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.10_VS_RencontreDepJeunes.pdf) |
| GUI03.11 | 03.11 Rencontres PromoBad | [GUI03.11_VS_RencontresPromoBad.pdf](pdf/GUI03.11_VS_RencontresPromoBad.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-03/GUI03.11_VS_RencontresPromoBad.pdf) |

### Statut des joueurs

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| GUI02.04 | 02.04 Catégories d'âge | [GUI02.04_ADM_InstructionCategorieAge.pdf](pdf/GUI02.04_ADM_InstructionCategorieAge.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-02/GUI02.04/GUI02.04_ADM_InstructionCategorieAge.pdf) |
| GUI02.04A01 | 02.04.A01 Tableau des catégories d'âge | [GUI02.04A01_ADM_TableauCategorieAge.pdf](pdf/GUI02.04A01_ADM_TableauCategorieAge.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-02/GUI02.04/GUI02.04A01_ADM_TableauCategorieAge.pdf) |
| GUI02.02 | 02.02 Statut des joueurs étrangers | [GUI02.02_ADM_StatutEtranger.pdf](pdf/GUI02.02_ADM_StatutEtranger.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-02/GUI02.02/GUI02.02_ADM_StatutEtranger.pdf) |
| GUI02.03 | 02.03 Règlement des mutations | [GUI02.03_VS_ReglementMutations.pdf](pdf/GUI02.03_VS_ReglementMutations.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-02/GUI02.03_VS_ReglementMutations.pdf) |

### Compétitions fédérales

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| GUI04.00A01 | 04.00.A01 Compétitions fédérales individuelles : modalités | [GUI04.00A01_VS_ModaliteCompetition.pdf](pdf/GUI04.00A01_VS_ModaliteCompetition.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.00/GUI04.00A01_VS_ModaliteCompetition.pdf) |
| GUI04.00A02 | 04.00.A02 Frais d'engagement | [GUI04.00A02_VS_FraisEngagement.pdf](pdf/GUI04.00A02_VS_FraisEngagement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.00/GUI04.00A02_VS_FraisEngagement.pdf) |
| GUI04.01 | 04.01 Championnats de France : règlement | [GUI04.01_VS_SeniorReglement.pdf](pdf/GUI04.01_VS_SeniorReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.01/GUI04.01_VS_SeniorReglement.pdf) |
| GUI04.01A01 | 04.01.A01 Championnats de France : règles de sélection | [GUI04.01A01_VS_SeniorSelection.pdf](pdf/GUI04.01A01_VS_SeniorSelection.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.01/GUI04.01A01_VS_SeniorSelection.pdf) |
| GUI04.01A02 | 04.01.A02 Championnats de France : dispositions de la saison | [GUI04.01A02_VS_SeniorDispositionsSaison.pdf](pdf/GUI04.01A02_VS_SeniorDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.01/GUI04.01A02_VS_SeniorDispositionsSaison.pdf) |
| GUI04.02 | 04.02 Championnats de France Jeunes : règlement | [GUI04.02_VS_JeunesReglement.pdf](pdf/GUI04.02_VS_JeunesReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.02/GUI04.02_VS_JeunesReglement.pdf) |
| GUI04.02A01 | 04.02.A01 Championnats de France Jeunes : dispositions de la saison | [GUI04.02A01_VS_JeuneDispositionsSaison.pdf](pdf/GUI04.02A01_VS_JeuneDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.02/GUI04.02A01_VS_JeuneDispositionsSaison.pdf) |
| GUI04.02A02 | 04.02.A02 Championnats de France Jeunes : règles de sélection | [GUI04.02A02_VS_JeunesSelection.pdf](pdf/GUI04.02A02_VS_JeunesSelection.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.02/GUI04.02A02_VS_JeunesSelection.pdf) |
| GUI04.03 | 04.03 Circuit Élite Jeunes : règlement | [GUI04.03_VS_CEJReglement.pdf](pdf/GUI04.03_VS_CEJReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.03/GUI04.03_VS_CEJReglement.pdf) |
| GUI04.03A01 | 04.03.A01 Circuit Élite Jeunes : dispositions de la saison | [GUI04.03A01_VS_CEJBACDispositionsSaison.pdf](pdf/GUI04.03A01_VS_CEJBACDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.03/GUI04.03A01_VS_CEJBACDispositionsSaison.pdf) |
| GUI04.03A02 | 04.03.A02 Circuit Élite Jeunes : classement | [GUI04.03A02_VS_CEJClassement.pdf](pdf/GUI04.03A02_VS_CEJClassement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.03/GUI04.03A02_VS_CEJClassement.pdf) |
| GUI04.04 | 04.04 Brassage d'Accession CEJ (BAC) | [GUI04.04_VS_BACReglement.pdf](pdf/GUI04.04_VS_BACReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.04_VS_BACReglement.pdf) |
| GUI04.05 | 04.05 Championnats de France Parabadminton : règlement | [GUI04.05_VS_ParabadReglement.pdf](pdf/GUI04.05_VS_ParabadReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.05/GUI04.05_VS_ParabadReglement.pdf) |
| GUI04.05A01 | 04.05.A01 Championnats de France Parabadminton : dispositions de la saison | [GUI04.05A01_VS_ParabadDispositionsSaison.pdf](pdf/GUI04.05A01_VS_ParabadDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.05/GUI04.05A01_VS_ParabadDispositionsSaison.pdf) |
| GUI04.06 | 04.06 Championnats de France Vétérans : règlement | [GUI04.06_VS_VeteransReglement.pdf](pdf/GUI04.06_VS_VeteransReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.06/GUI04.06_VS_VeteransReglement.pdf) |
| GUI04.06A01 | 04.06.A01 Championnats de France Vétérans : dispositions de la saison | [GUI04.06A01_VS_VeteranDispositionsSaison.pdf](pdf/GUI04.06A01_VS_VeteranDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.06/GUI04.06A01_VS_VeteranDispositionsSaison.pdf) |
| GUI04.07 | 04.07 Interclubs nationaux : règlement | [GUI04.07_VS_IcnReglement.pdf](pdf/GUI04.07_VS_IcnReglement.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07_VS_IcnReglement.pdf) |
| GUI04.07A01 | 04.07.A01 Interclubs nationaux : dispositions de la saison | [GUI04.07A01_VS_IcnDispositionsSaison.pdf](pdf/GUI04.07A01_VS_IcnDispositionsSaison.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A01_VS_IcnDispositionsSaison.pdf) |
| GUI04.07A02 | 04.07.A02 Interclubs nationaux : amendes et pénalités | [GUI04.07A02_VS_IcnAmendesSanctions.pdf](pdf/GUI04.07A02_VS_IcnAmendesSanctions.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A02_VS_IcnAmendesSanctions.pdf) |
| GUI04.07A04 | 04.07.A04 Interclubs nationaux : déroulement d'une rencontre | [GUI04.07A04_VS_IcnDeroulementRencontre.pdf](pdf/GUI04.07A04_VS_IcnDeroulementRencontre.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A04_VS_IcnDeroulementRencontre.pdf) |
| GUI04.07A05 | 04.07.A05 Interclubs nationaux : phases finales et barrages | [GUI04.07A05_VS_IcnModalitesPhasesFinales.pdf](pdf/GUI04.07A05_VS_IcnModalitesPhasesFinales.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A05_VS_IcnModalitesPhasesFinales.pdf) |
| GUI04.07A07 | 04.07.A07 Interclubs nationaux : constitution des poules | [GUI04.07A07_VS_IcnModaliteConstitutionDesPoules.pdf](pdf/GUI04.07A07_VS_IcnModaliteConstitutionDesPoules.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A07_VS_IcnModaliteConstitutionDesPoules.pdf) |
| GUI04.07A09 | 04.07.A09 Interclubs nationaux : justificatifs d'identité | [GUI04.07A09_VS_IcnJustificatifsdidentite.pdf](pdf/GUI04.07A09_VS_IcnJustificatifsdidentite.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-04/GUI04.07/GUI04.07A09_VS_IcnJustificatifsdidentite.pdf) |

### Discipline et conduite

| Référence | Texte | PDF | Source officielle |
|---|---|---|---|
| GUI07.01 | 07.01 Examen des réclamations et litiges | [GUI07.01_ADM_ReglementLitige.pdf](pdf/GUI07.01_ADM_ReglementLitige.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.01/GUI07.01_ADM_ReglementLitige.pdf) |
| GUI07.01A01 | 07.01.A01 Droits de consignation | [GUI07.01A01_ADM_Droitsdeconsignation.pdf](pdf/GUI07.01A01_ADM_Droitsdeconsignation.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.01/GUI07.01A01_ADM_Droitsdeconsignation.pdf) |
| GUI07.04 | 07.04 Gestion des cartons et des sanctions | [GUI07.04_VS_ReglementCartons.pdf](pdf/GUI07.04_VS_ReglementCartons.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.04/GUI07.04_VS_ReglementCartons.pdf) |
| GUI07.05 | 07.05 Gestion des forfaits et des sanctions | [GUI07.05_VS_ReglementForfaits.pdf](pdf/GUI07.05_VS_ReglementForfaits.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.05_VS_ReglementForfaits.pdf) |
| GUI07.06 | 07.06 Règlement cadre des pénalités sportives | [GUI07.06_VS_ReglementPenalitesSportives.pdf](pdf/GUI07.06_VS_ReglementPenalitesSportives.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.06_VS_ReglementPenalitesSportives.pdf) |
| GUI07.07 | 07.07 Code de conduite des conseillers, entraîneurs et éducateurs | [GUI07.07_VS_CodeConduiteEntraineurs.pdf](pdf/GUI07.07_VS_CodeConduiteEntraineurs.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.07_VS_CodeConduiteEntraineurs.pdf) |
| GUI07.08 | 07.08 Code de conduite des joueurs | [GUI07.08_VS_CodeConduiteJoueurs.pdf](pdf/GUI07.08_VS_CodeConduiteJoueurs.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.08_VS_CodeConduiteJoueurs.pdf) |
| GUI07.09 | 07.09 Code de conduite des officiels techniques | [GUI07.09_VS_CodeConduiteOfficiels.pdf](pdf/GUI07.09_VS_CodeConduiteOfficiels.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.09_VS_CodeConduiteOfficiels.pdf) |
| GUI07.12 | 07.12 Charte et gestion des officiels techniques | [GUI07.12_VS_CharteGestionOfficielsTechniques.pdf](pdf/GUI07.12_VS_CharteGestionOfficielsTechniques.pdf) | [lien](https://gdb.ffbad.org/files/2026-2027/GDB-07/GUI07.12_VS_CharteGestionOfficielsTechniques.pdf) |
