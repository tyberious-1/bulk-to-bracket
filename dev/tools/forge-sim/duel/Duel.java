// Duel.java: seats Claude as a real player against the Forge AI. Started by duel.sh (read its header); needs forge.jar from the btb-forge image.
import forge.*; import forge.ai.*; import forge.deck.*; import forge.deck.io.DeckSerializer; import forge.game.*; import forge.game.card.*;
import forge.game.combat.*; import forge.game.player.*; import forge.game.spellability.*; import forge.game.zone.*; import forge.game.phase.*;
import forge.game.ability.*; import forge.game.ability.effects.CharmEffect; import forge.game.trigger.*; import forge.util.collect.*;
import java.io.*; import java.nio.file.*; import java.util.*;
import org.apache.commons.lang3.tuple.*;

public class Duel {
  static PrintStream out; static final Deque<String> q = new ArrayDeque<>(), rp = new ArrayDeque<>();
  static void say(String s){ out.println(s); out.flush(); }
  static String read(){ // next answer; asks the outside world when the queue is empty
    if(!rp.isEmpty()){ String a=rp.poll(); say("  > "+a); return a; }
    if(!q.isEmpty()){ String a=q.poll(); say("  > "+a); return a; }
    say("@@WAIT");
    Path p=Paths.get("/w/io/in.txt");
    while(true){ try{ if(Files.exists(p)){ String t=Files.readString(p); Files.delete(p);
        for(String l:t.split("[;\n]")) if(!l.isBlank()) q.add(l.trim());
        if(!q.isEmpty()){ String a=q.poll(); say("  > "+a); return a; } }
        Thread.sleep(150);}catch(Exception e){ try{Thread.sleep(200);}catch(Exception x){} } } }

  static class Seat extends LobbyPlayerAi {
    Seat(String n){ super(n,null); setAiProfile("Default"); }
    @Override public Player createIngamePlayer(Game g,int id){ Player p=super.createIngamePlayer(g,id); p.dangerouslySetController(new Me(g,p,this)); return p; } }

  static class Me extends PlayerControllerAi {
    int seen=0; int lastT=-1; int skipTurn=-1; final Game g; final Player me;
    boolean paying=false;
    Me(Game g,Player p,LobbyPlayer l){ super(g,p,l); this.g=g; this.me=p; try{ java.lang.reflect.Field b=PlayerControllerAi.class.getDeclaredField("brains"); b.setAccessible(true); b.set(this,new Brain(p,g)); }catch(Exception e){ say("!! brain "+e); } }
    // costs: ask me which card to discard or sacrifice, but only while a spell is really being paid for (the AI also calls these to plan)
    class Brain extends AiController { Brain(Player p,Game g){ super(p,g); }
      CardCollection ask(String w,int n,String[] ty,SpellAbility sa,Iterable<Card> from){ CardCollection v=ty==null?new CardCollection(from):CardLists.getValidCards(from,ty,me,sa.getHostCard(),sa); v.remove(sa.getHostCard()); if(v.size()<n) return null; List<Card> r=pick(w+" to pay for "+d(sa),v,n,n); return r==null?null:new CardCollection(r); }
      @Override public CardCollection getCardsToDiscard(int n,String[] ty,SpellAbility sa){ if(paying){ CardCollection r=ask("DISCARD",n,ty,sa,me.getCardsIn(ZoneType.Hand)); if(r!=null) return r; } return super.getCardsToDiscard(n,ty,sa); }
      @Override public CardCollection getCardsToDiscard(int n,String[] ty,SpellAbility sa,CardCollectionView ex){ if(paying){ List<Card> h=new ArrayList<>(); for(Card c:me.getCardsIn(ZoneType.Hand)) if(ex==null||!ex.contains(c)) h.add(c); CardCollection r=ask("DISCARD",n,ty,sa,h); if(r!=null) return r; } return super.getCardsToDiscard(n,ty,sa,ex); }
      @Override public CardCollectionView chooseSacrificeType(String t,SpellAbility sa,boolean eff,int n,CardCollectionView ex){ if(paying){ List<Card> h=new ArrayList<>(); for(Card c:me.getCardsIn(ZoneType.Battlefield)) if(ex==null||!ex.contains(c)) h.add(c); CardCollection r=ask("SACRIFICE",n,t.split(";"),sa,h); if(r!=null) return r; } return super.chooseSacrificeType(t,sa,eff,n,ex); } }
    static String nm(Object o){ if(o instanceof Card){ Card c=(Card)o; return (c.isFaceDown()?"face-down":c.getName())+"("+c.getId()+")"+(c.isCreature()&&c.isInZone(ZoneType.Battlefield)?" "+c.getNetPower()+"/"+c.getNetToughness():""); } return String.valueOf(o); }
    void log(){ List<GameLogEntry> all=new ArrayList<>(g.getGameLog().getAllEntries()); 
      for(int i=seen;i<all.size();i++){ GameLogEntry e=all.get(i); String t=e.type().name(), m=e.message();
        if(t.equals("MANA")||t.equals("PHASE")) continue;
        if(t.equals("ZONE_CHANGE")&&(m.contains("from Library")||m.contains("to Hand")||m.contains("to Library"))&&!m.contains("Battlefield")) continue;
        say("  ["+t.toLowerCase()+"] "+owners(m.replace("\n"," / "))); } seen=all.size(); }
    // "Sai, Master Thopterist (534)" -> "Sai, Master Thopterist [Friend_Tellah's token]": the log gives only a card id, so say whose it is
    String owners(String m){ java.util.regex.Matcher x=java.util.regex.Pattern.compile("\\((\\d+)\\)").matcher(m); StringBuffer sb=new StringBuffer();
      while(x.find()){ String r=x.group(); try{ Card c=g.findById(Integer.parseInt(x.group(1))); if(c!=null&&c.getOwner()!=null) r="["+c.getOwner().getName()+"'s"+(c.isToken()?" token":"")+"]"; }catch(Throwable e){} x.appendReplacement(sb,java.util.regex.Matcher.quoteReplacement(r)); }
      x.appendTail(sb); return sb.toString(); }
    // keywords that decide attacks and blocks, shown next to each creature: "Hemmer 2/3 {REACH}"
    String kws(Card k){ StringBuilder b=new StringBuilder(); for(String w:new String[]{"Flying","Reach","Defender","Deathtouch","First Strike","Double Strike","Vigilance","Trample","Menace","Indestructible","Hexproof"}) if(k.hasKeyword(w)) b.append(b.length()>0?" ":"").append(w.toUpperCase()); return b.length()==0?"":" {"+b+"}"; }
    // who could block a flier / a ground creature among a player's untapped creatures
    String blockersOf(Player d){ StringBuilder f=new StringBuilder(), gr=new StringBuilder(); for(Card k:d.getCreaturesInPlay()){ if(k.isTapped()) continue; String n=k.getName()+" "+k.getNetPower()+"/"+k.getNetToughness(); gr.append(gr.length()>0?", ":"").append(n); if(k.hasKeyword("Flying")||k.hasKeyword("Reach")) f.append(f.length()>0?", ":"").append(n); }
      return d.getName()+": fliers can be blocked by "+(f.length()==0?"NOTHING":f)+" | ground blocked by "+(gr.length()==0?"nothing":gr); }
    String board(Player p){ StringBuilder l=new StringBuilder(), c=new StringBuilder(), o=new StringBuilder(); Map<String,Integer> cs=new LinkedHashMap<>();
      int up=0,n=0; for(Card k:p.getCardsIn(ZoneType.Battlefield)){ String ctr=k.getCounters().isEmpty()?"":" "+k.getCounters();
        if(k.isLand()&&!k.isCreature()){ n++; if(!k.isTapped())up++; l.append(k.getName()).append(k.isTapped()?"(T), ":", "); }
        else { String s=k.getName()+(k.isCreature()?" "+k.getNetPower()+"/"+k.getNetToughness()+kws(k):"")+ctr+(k.getAttachedTo()!=null?" on "+k.getAttachedTo().getName():"")+(k.isTapped()?" T":"")+(k.isCreature()&&k.isSick()?" sick":""); cs.merge(s,1,Integer::sum);} }
      cs.forEach((k,v)->o.append(v>1?v+"x ":"").append(k).append("; "));
      return p.getName()+": life "+p.getLife()+", hand "+p.getCardsIn(ZoneType.Hand).size()+", lands "+up+"/"+n+" up ["+l+"]\n     board: "+o; }
    void state(){ say("-- "+(g.getPhaseHandler().getPhase()==null?"pregame":"T"+g.getPhaseHandler().getTurn()+" "+g.getPhaseHandler().getPlayerTurn().getName()+" "+g.getPhaseHandler().getPhase()));
      for(Player p:g.getPlayers()) say("   "+board(p));
      for(Player p:g.getPlayers()) for(Card c:p.getCardsIn(ZoneType.Command)) if(c.isCommander()){ int n=p.getCommanderCast(c); say("   COMMAND ZONE "+p.getName()+": "+c.getName()+" "+c.getManaCost()+" - cast "+n+"x so far, commander tax +"+(2*n)+" generic, so it costs "+c.getManaCost()+" + {"+(2*n)+"}"); }
      StringBuilder h=new StringBuilder("   MY HAND: "); for(Card c:me.getCardsIn(ZoneType.Hand)) h.append(c.getName()).append(c.isLand()?" (L)":" "+c.getManaCost()).append("; ");
      say(h.toString()); for(SpellAbilityStackInstance s:g.getStack()) say("   STACK: "+nm(s.getSourceCard())+" | "+s.getStackDescription()); }
    boolean meta(String a){ if(a.equals("s")){state();return true;}
      if(a.startsWith("r ")){ String w=a.substring(2).toLowerCase(); Set<String> d=new HashSet<>(); for(Player p:g.getPlayers()) for(ZoneType z:new ZoneType[]{ZoneType.Battlefield,ZoneType.Graveyard,ZoneType.Exile,ZoneType.Command,ZoneType.Stack,ZoneType.Hand}) { if(z==ZoneType.Hand&&p!=me) continue;
          for(Card c:p.getCardsIn(z)) if(c.getName().toLowerCase().contains(w)&&d.add(c.getName())) say("   "+c.getName()+" "+c.getManaCost()+" "+c.getType()+": "+c.getOracleText().replace("\\n"," / ").replace("\n"," / ")); } return true; }
      if(a.startsWith("g")&&a.length()==1){ for(Player p:g.getPlayers()) say("   "+p.getName()+" graveyard: "+p.getCardsIn(ZoneType.Graveyard)+" exile: "+p.getCardsIn(ZoneType.Exile)); return true; }
      return false; }
    // null = let the AI decide
    <T> List<T> pick(String title,Iterable<T> opts,int min,int max){ List<T> l=new ArrayList<>(); for(T t:opts) l.add(t);
      if(l.isEmpty()) return new ArrayList<>(); if(l.size()==1&&min>=1) return l;
      log(); say("?? "+title+"  [choose "+min+"-"+max+"]"); for(int i=0;i<l.size();i++) say("   "+(i+1)+") "+nm(l.get(i)));
      while(true){ String a=read(); if(meta(a)) continue; if(a.equals("ai")) return null; if(a.equals("-")){ if(min==0) return new ArrayList<>(); say("!! need "+min); q.clear(); continue; }
        try{ List<T> r=new ArrayList<>(); for(String s:a.split("[, ]+")) r.add(l.get(Integer.parseInt(s)-1)); if(r.size()<min||r.size()>max) throw new Exception("count"); return r; }catch(Exception e){ say("!! bad answer "+a); q.clear(); } } }
    Boolean yes(String t){ log(); say("?? "+t+"  [y/n/ai]"); while(true){ String a=read(); if(meta(a)) continue; if(a.equals("y")) return true; if(a.equals("n")) return false; if(a.equals("ai")) return null; say("!! y/n"); q.clear(); } }
    int num(String t,int lo,int hi){ if(hi<=lo) return lo; log(); say("?? "+t+"  [number "+lo+"-"+hi+"]"); while(true){ String a=read(); if(meta(a)) continue; try{int v=Integer.parseInt(a); if(v>=lo&&v<=hi) return v;}catch(Exception e){} say("!! number"); q.clear(); } }
    static String d(SpellAbility s){ String x=s==null?"":String.valueOf(s.getHostCard()==null?"":s.getHostCard().getName()); return x; }

    boolean targets(SpellAbility root){ SpellAbility s=root; while(s!=null){ if(s.usesTargeting()){ s.resetTargets(); TargetRestrictions tr=s.getTargetRestrictions();
          int max=s.getMaxTargets(), min=s.getMinTargets(); boolean div=s.isDividedAsYouChoose();
          while(s.getTargets().size()<max){ List<GameObject> c=new ArrayList<>();
            if(tr.getZone()!=null&&tr.getZone().contains(ZoneType.Stack)) for(SpellAbilityStackInstance i:g.getStack()) if(s.canTargetSpellAbility(i.getSpellAbility())) c.add(i.getSpellAbility());
            for(GameEntity e:tr.getAllCandidates(s,false)) if(!s.getTargets().contains(e)&&s.canTarget(e)) c.add(e);
            c.removeIf(x->s_contains(root,x)&&false);
            int have=s.getTargets().size(); if(c.isEmpty()) break;
            List<GameObject> r=pick("target "+(have+1)+" of "+min+"-"+max+" for "+d(root)+": "+s.getDescription(),c,have>=min?0:1,1);
            if(r==null){ s.resetTargets(); return getAi().doTrigger(root,true); } if(r.isEmpty()) break;
            s.getTargets().add(r.get(0)); if(div){ int left=s.getStillToDivide(); s.addDividedAllocation(r.get(0), num("how much of "+left,1,left)); if(s.getStillToDivide()<=0) break; } }
          if(!s.isTargetNumberValid()){ say("!! not enough legal targets"); return false; } } s=s.getSubAbility(); } return true; }
    boolean s_contains(SpellAbility a,Object o){ return false; }

    List<SpellAbility> options(){ List<SpellAbility> r=new ArrayList<>(), late=new ArrayList<>(); // late: loyalty abilities the AI would refuse; listed last so old replays keep their numbers
      Set<String> dd=new HashSet<>();
      CardCollection cc=new CardCollection(ComputerUtilAbility.getAvailableCards(g,me)); cc.addAll(me.getCardsIn(ZoneType.Hand)); cc.addAll(me.getCardsIn(ZoneType.Command)); cc.addAll(me.getCardsIn(ZoneType.Battlefield));
      List<SpellAbility> all=new ArrayList<>(); for(Card c:cc) all.addAll(c.getAllPossibleAbilities(me,true));
      for(SpellAbility s0:new ArrayList<>(all)) try{ s0.setActivatingPlayer(me); List<OptionalCostValue> ov=GameActionUtil.getOptionalCostValues(s0); for(OptionalCostValue v:ov){ SpellAbility n=GameActionUtil.addOptionalCosts(s0,List.of(v)); if(n!=null&&n!=s0) all.add(n); } }catch(Exception e){}
      for(SpellAbility s:all){ try{ if(s==null||s.isManaAbility()) continue; s.setActivatingPlayer(me); if(!s.canPlay()) continue;
          if(!s.isLandAbility()&&!ComputerUtilMana.canPayManaCost(s,me,0,false)) continue; if(!s.isLandAbility()&&!ComputerUtilCost.canPayCost(s,me,false)){ if(s.isPwAbility()&&!s.getHostCard().isSick()) late.add(s); continue; }
          boolean ok=true; if(s.usesTargeting()&&s.getMinTargets()>0){ TargetRestrictions tr=s.getTargetRestrictions(); if(tr.getZone()!=null&&tr.getZone().contains(ZoneType.Stack)){ ok=false; for(SpellAbilityStackInstance i:g.getStack()) if(s.canTargetSpellAbility(i.getSpellAbility())) ok=true; } else ok=tr.hasCandidates(s); }
          if(!ok) continue; if(dd.add(s.getHostCard().getName()+"|"+(s.getPayCosts()==null?"":s.getPayCosts().toSimpleString())+"|"+(s.getHostCard().isInZone(ZoneType.Battlefield)?s.getHostCard().getId():"")+"|"+s)) r.add(s); }catch(Exception e){ say("!! option "+e); } } if(rp.isEmpty()) for(SpellAbility s:late) if(dd.add("late"+s)) r.add(s); return r; }

    @Override public List<SpellAbility> chooseSpellAbilityToPlay(){ PhaseHandler ph=g.getPhaseHandler(); boolean mine=ph.isPlayerTurn(me); PhaseType pt=ph.getPhase();
      boolean theirs=!g.getStack().isEmpty()&&g.getStack().peekAbility().getActivatingPlayer()!=me;
      if(ph.getTurn()!=lastT){ lastT=ph.getTurn(); if(!q.isEmpty()){ say("!! dropped leftover answers "+q); q.clear(); } }
      boolean stop=theirs||(g.getStack().isEmpty()&&((mine&&(pt==PhaseType.MAIN1||pt==PhaseType.MAIN2))||(!mine&&(pt==PhaseType.END_OF_TURN||pt==PhaseType.COMBAT_DECLARE_ATTACKERS))||(mine&&pt==PhaseType.COMBAT_DECLARE_BLOCKERS)));
      if(!stop) return null; if(!theirs&&skipTurn==ph.getTurn()) return null;
      List<SpellAbility> o=options(); if(o.isEmpty()) return null;
      if(!(mine&&g.getStack().isEmpty()&&pt!=PhaseType.COMBAT_DECLARE_BLOCKERS)){ boolean any=false; for(SpellAbility s:o) if(s.getHostCard().isInZone(ZoneType.Hand)||s.getHostCard().getName().contains("Whirlermaker")) any=true; if(!any) return null; }
      log(); state(); say("?? YOUR MOVE (p/e + turn number)"); for(int i=0;i<o.size();i++){ SpellAbility s=o.get(i); String ds=String.valueOf(s); say("   "+(i+1)+") "+d(s)+(s.isSpell()||s.isLandAbility()?"":" [ability]")+" "+(s.getPayCosts()==null?"":s.getPayCosts().toSimpleString())+" :: "+ds.substring(0,Math.min(110,ds.length()))); }
      while(true){ String a=read(); if(meta(a)) continue; if(a.matches("[pe][0-9]*")){ if(!a.substring(1).equals(""+ph.getTurn())){ say("!! pass must name the turn: "+a.charAt(0)+ph.getTurn()); q.clear(); continue; } if(a.startsWith("e")) skipTurn=ph.getTurn(); return null; }
        if(a.startsWith("t ")){ for(String w:a.substring(2).split(",")){ Card l=null; for(Card k:me.getCardsIn(ZoneType.Battlefield)) if(!k.isTapped()&&k.getName().toLowerCase().contains(w.trim().toLowerCase())&&!k.getManaAbilities().isEmpty()){ l=k; break; } if(l==null){ say("!! no untapped "+w); q.clear(); break; } SpellAbility ma=l.getManaAbilities().get(0); ma.setActivatingPlayer(me); ComputerUtil.playNoStack(me,ma,g,true); } say("   mana pool: "+me.getManaPool()+" total "+me.getManaPool().totalMana()); o=options(); for(int i=0;i<o.size();i++) say("   "+(i+1)+") "+d(o.get(i))+" "+(o.get(i).getPayCosts()==null?"":o.get(i).getPayCosts().toSimpleString())); continue; }
        SpellAbility s=null; if(a.startsWith("c ")){ Set<String> kinds=new LinkedHashSet<>(); for(int i=0;i<o.size();i++) if(d(o.get(i)).toLowerCase().contains(a.substring(2).toLowerCase())){ if(s==null) s=o.get(i); kinds.add(d(o.get(i))+" "+(o.get(i).getPayCosts()==null?"":o.get(i).getPayCosts().toSimpleString())); } if(kinds.size()>1&&rp.isEmpty()){ say("!! more than one play matches, use the number: "+kinds); q.clear(); continue; } } else try{ s=o.get(Integer.parseInt(a)-1);}catch(Exception e){}
        if(s==null){ say("!! no such play: "+a); q.clear(); continue; }
        if(s.costHasManaX()){ int hi=0; for(int x=1;x<30;x++){ s.setXManaCostPaid(x); if(ComputerUtilMana.canPayManaCost(s,me,0,false)) hi=x; else break; } s.setXManaCostPaid(num("X for "+d(s),0,hi)); }
        if(s.getApi()!=ApiType.Charm&&!s.isLandAbility()&&!targets(s)){ q.clear(); continue; }
        List<SpellAbility> r=new ArrayList<>(); r.add(s); return r; } }
    @Override public boolean playChosenSpellAbility(SpellAbility s){ if(s.isLandAbility()) return super.playChosenSpellAbility(s);
      paying=true; boolean ok; try{ ok=playWithRollback(s, s.getApi()==ApiType.Charm? x->targets(x) : null); }finally{ paying=false; } if(!ok){ say("!! FAILED to play "+d(s)); q.clear(); } return ok; }

    @Override public List<AbilitySub> chooseModeForAbility(SpellAbility sa,List<AbilitySub> poss,int min,int num,boolean rep){ List<AbilitySub> r=pick("modes for "+d(sa),poss,min,num); return r==null?super.chooseModeForAbility(sa,poss,min,num,rep):r; }
    @Override public boolean chooseTargetsFor(SpellAbility sa){ return targets(sa); }
    @Override public void orderAndPlaySimultaneousSa(List<SpellAbility> l){ for(SpellAbility s:l){ boolean t=false; for(SpellAbility x=s;x!=null;x=x.getSubAbility()) if(x.usesTargeting()) t=true;
        if(s.isTrigger()&&!s.isCopied()&&(t||s.getApi()==ApiType.Charm)){ say("   trigger: "+d(s)+": "+s.getStackDescription()); if(s.getApi()==ApiType.Charm&&!CharmEffect.makeChoices(s)) continue; if(targets(s)) ComputerUtil.playStack(s,me,g); }
        // the AI resets X to its leftover mana for an enter trigger (Gadwick drew 0 of 2, 2026-12-17): play those directly
        else if(s.isTrigger()&&s.getHostCard().getXManaCostPaid()>0) ComputerUtil.playStack(s,me,g);
        else super.orderAndPlaySimultaneousSa(new ArrayList<>(List.of(s))); } }
    @Override public boolean confirmTrigger(WrappedAbility w){ Boolean b=yes("use trigger "+d(w)+": "+w.getStackDescription()); return b==null?super.confirmTrigger(w):b; }
    @Override public boolean confirmAction(SpellAbility sa,PlayerActionConfirmMode m,String msg,List<String> o,Card c,Map<String,Object> p){ Boolean b=yes(d(sa)+": "+msg); return b==null?super.confirmAction(sa,m,msg,o,c,p):b; }
    @Override public boolean payCostToPreventEffect(forge.game.cost.Cost c,SpellAbility sa,boolean a,FCollectionView<Player> ps){ if(!ComputerUtilCost.canPayCost(c,sa,me,true)) return false; Boolean b=yes("pay "+c.toSimpleString()+" for "+d(sa)+": "+sa.getDescription()); if(b==null) return super.payCostToPreventEffect(c,sa,a,ps); return b&&super.payCostToPreventEffect(c,sa,a,ps); }
    @Override public boolean mulliganKeepHand(Player p,int n){ state(); Boolean b=yes("keep this hand?"); return b==null?super.mulliganKeepHand(p,n):b; }
    @Override public CardCollectionView tuckCardsViaMulligan(CardCollectionView h,int n){ List<Card> r=pick("put on bottom",h,n,n); return r==null?super.tuckCardsViaMulligan(h,n):new CardCollection(r); }
    @Override public <T extends GameEntity> T chooseSingleEntityForEffect(FCollectionView<T> o,DelayedReveal dr,SpellAbility sa,String t,boolean opt,Player rel,Map<String,Object> p){ if(dr!=null) say("   you see: "+dr.getCards()); List<T> r=pick(d(sa)+": "+t,o,opt?0:1,1); if(r==null) return super.chooseSingleEntityForEffect(o,null,sa,t,opt,rel,p); return r.isEmpty()?null:r.get(0); }
    @Override public CardCollectionView chooseCardsForEffect(CardCollectionView o,SpellAbility sa,String t,int min,int max,boolean opt,Map<String,Object> p){ List<Card> r=pick(d(sa)+": "+t,o,opt?0:Math.min(min,o.size()),max); return r==null?super.chooseCardsForEffect(o,sa,t,min,max,opt,p):new CardCollection(r); }
    @Override public Card chooseSingleCardForZoneChange(ZoneType z,List<ZoneType> or,SpellAbility sa,CardCollection f,DelayedReveal dr,String t,boolean opt,Player dec){ List<Card> r=pick(d(sa)+" to "+z+": "+t,f,opt?0:1,1); if(r==null) return super.chooseSingleCardForZoneChange(z,or,sa,f,dr,t,opt,dec); return r.isEmpty()?null:r.get(0); }
    @Override public ImmutablePair<CardCollection,CardCollection> arrangeForScry(CardCollection top){ List<Card> r=pick("SCRY: which go to the BOTTOM",top.size()==1?dup(top):top,0,top.size()); if(r==null) return super.arrangeForScry(top); CardCollection b=new CardCollection(r), k=new CardCollection(top); k.removeAll(b); return ImmutablePair.of(k,b); }
    @Override public ImmutablePair<CardCollection,CardCollection> arrangeForSurveil(CardCollection top){ List<Card> r=pick("SURVEIL: which go to the GRAVEYARD",top,0,top.size()); if(r==null) return super.arrangeForSurveil(top); CardCollection b=new CardCollection(r), k=new CardCollection(top); k.removeAll(b); return ImmutablePair.of(k,b); }
    Iterable<Card> dup(CardCollection c){ return c; }
    @Override public CardCollection chooseCardsToDiscardFrom(Player p,SpellAbility sa,CardCollection v,int min,int max,DelayedReveal x){ List<Card> r=pick("discard for "+d(sa),v,min,max); return r==null?super.chooseCardsToDiscardFrom(p,sa,v,min,max,x):new CardCollection(r); }
    @Override public CardCollectionView chooseCardsToDiscardToMaximumHandSize(int n){ List<Card> r=pick("discard to hand size",me.getCardsIn(ZoneType.Hand),n,n); return r==null?super.chooseCardsToDiscardToMaximumHandSize(n):new CardCollection(r); }
    @Override public CardCollectionView choosePermanentsToSacrifice(SpellAbility sa,int min,int max,CardCollectionView v,String m){ List<Card> r=pick("sacrifice for "+d(sa)+" "+m,v,Math.min(min,v.size()),max); return r==null?super.choosePermanentsToSacrifice(sa,min,max,v,m):new CardCollection(r); }
    @Override public SpellAbility chooseSingleSpellForEffect(List<SpellAbility> l,SpellAbility sa,String t,Map<String,Object> p){ List<SpellAbility> r=pick(d(sa)+": "+t,l,1,1); return r==null?super.chooseSingleSpellForEffect(l,sa,t,p):r.get(0); }
    @Override public String chooseSomeType(String k,SpellAbility sa,Collection<String> v,boolean o){ log(); say("?? name a "+k+" for "+d(sa)); while(true){ String a=read(); if(meta(a)) continue; if(a.equals("ai")) return super.chooseSomeType(k,sa,v,o); if(v.contains(a)) return a; say("!! not valid"); q.clear(); } }
    @Override public void declareAttackers(Player atk,Combat c){ if(atk!=me){ super.declareAttackers(atk,c); return; } List<Card> can=new ArrayList<>(CombatUtil.getPossibleAttackers(me)); if(can.isEmpty()) return; List<GameEntity> df=new ArrayList<>(); for(GameEntity e:c.getDefenders()) df.add(e);
      log(); state(); say("?? ATTACK (numbers, all, - none; a>d picks the defender)"); for(int i=0;i<can.size();i++) say("   "+(i+1)+") "+nm(can.get(i))); for(int i=0;i<df.size();i++) say("   defender "+(i+1)+") "+nm(df.get(i))); for(GameEntity d:df) if(d instanceof Player) say("   BLOCKERS "+blockersOf((Player)d));
      while(true){ String a=read(); if(meta(a)) continue; if(a.equals("-")) return; if(a.equals("ai")){ super.declareAttackers(atk,c); return; }
        try{ for(Card k:new ArrayList<>(c.getAttackers())) c.removeFromCombat(k); if(a.equals("all")) for(Card k:can) c.addAttacker(k,df.get(0)); else for(String s:a.split("[, ]+")){ String[] t=s.split(">"); c.addAttacker(can.get(Integer.parseInt(t[0])-1),df.get(t.length>1?Integer.parseInt(t[1])-1:0)); }
          if(CombatUtil.validateAttackers(c)) return; say("!! illegal attack"); }catch(Exception e){ say("!! bad "+a); } q.clear(); } }
    @Override public void declareBlockers(Player dp,Combat c){ List<Card> at=new ArrayList<>(); for(Card k:c.getAttackers()) if(c.getDefenderPlayerByAttacker(k)==me) at.add(k); List<Card> bl=new ArrayList<>(); for(Card k:me.getCardsIn(ZoneType.Battlefield)) if(k.isCreature()&&!k.isTapped()) for(Card a:at) if(CombatUtil.canBlock(a,k)){ bl.add(k); break; }
      log(); if(at.isEmpty()) return; say("-- incoming: "); for(int i=0;i<at.size();i++) say("   attacker "+(i+1)+") "+nm(at.get(i))+" "+at.get(i).getUnhiddenKeywords()+" -> "+nm(c.getDefenderByAttacker(at.get(i)))); if(bl.isEmpty()) return; state();
      say("?? BLOCK (blocker>attacker, comma list, - none)"); for(int i=0;i<bl.size();i++) say("   blocker "+(i+1)+") "+nm(bl.get(i)));
      while(true){ String a=read(); if(meta(a)) continue; if(a.equals("-")) return; if(a.equals("ai")){ super.declareBlockers(dp,c); return; } List<Card[]> done=new ArrayList<>(); String err=null;
        try{ for(String s:a.split("[, ]+")){ String[] t=s.split(">"); Card b=bl.get(Integer.parseInt(t[0])-1), k=at.get(Integer.parseInt(t[1])-1); if(!CombatUtil.canBlock(k,b)) throw new Exception(nm(b)+" cannot block "+nm(k)); c.addBlocker(k,b); done.add(new Card[]{k,b}); } err=CombatUtil.validateBlocks(c,me); }catch(Exception e){ err=e.toString(); }
        if(err==null) return; say("!! "+err); for(Card[] x:done) c.removeBlockAssignment(x[0],x[1]); q.clear(); } }
    @Override public void reveal(CardCollectionView cs,ZoneType z,Player o,String m,boolean b){ say("   reveal "+(m==null?"":m)+" "+z+" of "+o+": "+cs); }
  }

  public static void main(String[] a) throws Exception {
    out=new PrintStream(new FileOutputStream("/w/io/out.txt"),true); System.setProperty("java.awt.headless","true"); if(Files.exists(Paths.get("/w/replay.txt"))) for(String l:Files.readAllLines(Paths.get("/w/replay.txt"))) if(!l.isBlank()) rp.add(l);
    forge.gui.GuiBase.setInterface(new GuiDesktop()); forge.model.FModel.initialize(null,null);
    forge.util.MyRandom.setRandom(new Random(Long.parseLong(a[2])));
    GameRules r=new GameRules(GameType.Commander); r.setAppliedVariants(EnumSet.of(GameType.Commander)); r.setGamesPerMatch(1); r.setSimTimeout(999999);
    // a[1] is one opponent deck, or a comma list for a multiplayer game (2026-12-18); each AI is named for its deck file
    Deck mine=DeckSerializer.fromFile(new File(a[0])); List<RegisteredPlayer> ps=new ArrayList<>();
    RegisteredPlayer m=RegisteredPlayer.forCommander(mine); m.setPlayer(new Seat("Claude")); ps.add(m);
    String[] os=a[1].split(","); for(int i=0;i<os.length;i++){ RegisteredPlayer o=RegisteredPlayer.forCommander(DeckSerializer.fromFile(new File(os[i]))); String nmo=os.length==1?"Forge":new File(os[i]).getName().replace(".dck",""); o.setPlayer(forge.player.GamePlayerUtil.createAiPlayer(nmo,i+1,"Hardest")); ps.add(o); }
    Match mt=new Match(r,ps,"duel"); Game g=mt.createGame(); g.setNoGUIUser(); 
    try{ mt.startGame(g); }catch(Throwable t){ t.printStackTrace(out); }
    for(Player p:g.getRegisteredPlayers()) if(p.getController() instanceof Me) ((Me)p.getController()).log(); say("@@OVER "+(g.getOutcome()==null?"none":g.getOutcome().getWinningLobbyPlayer()==null?"draw":g.getOutcome().getWinningLobbyPlayer().getName())); System.exit(0);
  }
}
