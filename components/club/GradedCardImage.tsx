export default function GradedCardImage({ image, name, grade, grader, eager = false }: { image: string; name: string; grade: string; grader: string; eager?: boolean }) {
  if(image==="/cards/launch/starters.webp")return <div className="selection-trio" aria-label="Three sequential Japanese PSA 10 starter slabs">{[{image:"bulbasaur",name:"Bulbasaur #050"},{image:"starter-charmander",name:"Charmander #051"},{image:"squirtle",name:"Squirtle #052"}].map(card=><GradedCardImage key={card.image} image={`/cards/launch/${card.image}.webp`} name={card.name} grade={grade} grader={grader} eager={eager}/>)}</div>;
  return <div className="selection-slab" data-grader={grader}>
    <div className="selection-slab-label"><span>{name}</span><strong>{grade}</strong><small>GRADED POKÉMON</small></div>
    <img src={image} alt={`${name}, ${grade}`} width={600} height={825} loading={eager ? "eager" : "lazy"} />
  </div>;
}
